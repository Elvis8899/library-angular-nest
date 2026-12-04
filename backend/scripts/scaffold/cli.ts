import {
  Check,
  Method,
  missingImports,
  parseFields,
  registerBinding,
  registerInAppModules,
  registerInModule,
  registerRoute,
  registerTable,
  ScaffoldFile,
  scaffoldFiles,
  ScaffoldOptions,
  SpecKind,
  startModule,
  UseCaseKind,
} from "@scripts/scaffold/templates";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const usage = `Uso: bun run scaffold <module> <useCase> command|query [opções]

  --route <rota>      depois de v1/, com :params (padrão: <module>)
  --method <m>        get, post, put ou delete (padrão: post num command, get numa query)
  --fields <campos>   o corpo de um command: nome:tipo, com ? se opcional
                      (string, number, int, boolean, date, uuid), ex. "name:string,qty?:int"
  --check <c>         roles (só administradores) ou auth (qualquer usuário
                      logado; padrão)
  --spec <s>          unit, e2e ou none (padrão: unit)
  --tag <tag>         a tag do Swagger (padrão: a da tabela de rotas do módulo)

Ex.: bun run scaffold user renameUser command --route "users/:id/name" --method put --fields "name:string" --check roles`;

const camelCase = /^[a-z][a-zA-Z0-9]*$/;
const root = join(__dirname, "..", "..");

const fail = (message: string): never => {
  console.error(`${message}\n\n${usage}`);
  process.exit(1);
};

const pick = <T extends string>(
  value: string,
  allowed: readonly T[],
  flag: string,
): T =>
  allowed.find((each) => each === value) ?? fail(`${flag} inválido: ${value}`);

const parseArgs = (argv: string[]): ScaffoldOptions => {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index] ?? "";
    if (arg.startsWith("--")) flags.set(arg.slice(2), argv[++index] ?? "");
    else positional.push(arg);
  }
  const [module = "", useCase = "", rawKind = ""] = positional;
  if (!camelCase.test(module) || !camelCase.test(useCase))
    fail("O módulo e o caso de uso são camelCase.");
  const kind = pick<UseCaseKind>(rawKind, ["command", "query"], "Tipo");
  const route = flags.get("route") ?? module;
  return {
    module,
    useCase,
    kind,
    route,
    method: pick<Method>(
      flags.get("method") ?? (kind === "command" ? "post" : "get"),
      ["get", "post", "put", "delete"],
      "--method",
    ),
    fields: kind === "command" ? parseFields(flags.get("fields") ?? "") : [],
    check: pick<Check>(
      flags.get("check") ?? "auth",
      ["roles", "auth"],
      "--check",
    ),
    spec: pick<SpecKind>(
      flags.get("spec") ?? "unit",
      ["unit", "e2e", "none"],
      "--spec",
    ),
    tag: flags.get("tag") ?? existingTag(module) ?? module,
  };
};

// The module's bindRoutes table, and the Swagger tag it already uses
const bindingsFileOf = (module: string): string =>
  join(root, "src/modules", module, `${module}.bindings.ts`);

const existingTag = (module: string): string | undefined => {
  const file = bindingsFileOf(module);
  return existsSync(file)
    ? /bindRoutes\(\s*"([^"]+)"/.exec(readFileSync(file, "utf8"))?.[1]
    : undefined;
};

const write = ({ path, content, append }: ScaffoldFile): string => {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  if (!append) {
    writeFileSync(file, content);
    return file;
  }
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  const missing = missingImports(current, append.imports);
  writeFileSync(
    file,
    `${missing.join("\n")}${missing.length ? "\n" : ""}${current}${content}`,
  );
  return file;
};

const main = () => {
  const options = parseArgs(process.argv.slice(2));
  const files = scaffoldFiles(options);
  // Nothing is written when any new file is already there
  const taken = files.filter(
    ({ path, append }) => !append && existsSync(join(root, path)),
  );
  if (taken.length)
    fail(`Já existe: ${taken.map(({ path }) => path).join(", ")}`);
  const written = files.map(write);

  // The route's binding, in the module's table (started when it has none)
  const bindingsFile = bindingsFileOf(options.module);
  const tableStarted = !existsSync(bindingsFile);
  writeFileSync(
    bindingsFile,
    registerBinding(
      tableStarted ? null : readFileSync(bindingsFile, "utf8"),
      options,
    ),
  );
  written.push(bindingsFile);

  // The use case among its module's providers, and a table just started
  // among its routes; a module just started among the app's modules
  const moduleFile = join(
    root,
    "src/modules",
    options.module,
    `${options.module}.module.ts`,
  );
  const notes: string[] = [];
  if (existsSync(moduleFile)) {
    const registered = registerInModule(
      readFileSync(moduleFile, "utf8"),
      options,
      tableStarted,
    );
    if (registered) {
      writeFileSync(moduleFile, registered);
      written.push(moduleFile);
    } else
      notes.push(
        `Registre o caso de uso em ${options.module}.module.ts${tableStarted ? ` e junte ${options.module}Bindings às suas rotas` : ""}.`,
      );
  } else {
    writeFileSync(moduleFile, startModule(options));
    written.push(moduleFile);
    const appModulesFile = join(root, "src/app.modules.ts");
    const joined = registerInAppModules(
      readFileSync(appModulesFile, "utf8"),
      options,
    );
    if (joined) {
      writeFileSync(appModulesFile, joined);
      written.push(appModulesFile);
    } else
      notes.push(
        `Junte ${options.module}Module aos módulos em src/app.modules.ts.`,
      );
  }

  // The route, in the module's table of the contracts (started when the
  // module has none, then exported and joined in apiRoutes.ts)
  const contracts = join(root, "../packages/contracts/src");
  const routesFile = join(contracts, options.module, "routes.ts");
  const route = registerRoute(
    existsSync(routesFile) ? readFileSync(routesFile, "utf8") : null,
    options,
  );
  writeFileSync(routesFile, route.content);
  written.push(routesFile);
  if (route.created) {
    const apiRoutesFile = join(contracts, "apiRoutes.ts");
    const joined = registerTable(readFileSync(apiRoutesFile, "utf8"), options);
    if (joined) {
      writeFileSync(apiRoutesFile, joined);
      written.push(apiRoutesFile);
    } else
      notes.push(
        `Junte ${options.module}Routes em apiRouteTables (apiRoutes.ts).`,
      );
    written.push(
      write({
        path: "../packages/contracts/src/index.ts",
        content: "",
        append: {
          imports: [`export * from "./${options.module}/routes.js";`],
        },
      }),
    );
  }

  // Sorts and merges the imports, and lays the code out
  execFileSync("npx", ["prettier", "--write", ...written], {
    cwd: root,
    stdio: "ignore",
  });

  console.log(
    [
      "Arquivos:",
      ...written.map((file) => `  ${relative(root, file)}`),
      "",
      "Falta: as regras (domain/), o repositório e as respostas de erro no Swagger;",
      "o teste gerado é só o começo. Rode bun run contracts:build (na raiz) para os apps verem o contrato.",
      ...notes,
    ].join("\n"),
  );
};

main();
