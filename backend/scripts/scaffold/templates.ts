// The files `bun run scaffold` writes for one use case, as text. Pure, so the
// spec can check them without touching the disk; cli.ts writes them

export type UseCaseKind = "command" | "query";
export type FieldType =
  "string" | "number" | "int" | "boolean" | "date" | "uuid";
export type Check = "roles" | "auth";
export type SpecKind = "unit" | "e2e" | "none";
export type Method = "get" | "post" | "put" | "delete";

export interface Field {
  name: string;
  type: FieldType;
  optional: boolean;
}

export interface ScaffoldOptions {
  module: string;
  useCase: string;
  kind: UseCaseKind;
  route: string;
  method: Method;
  fields: Field[];
  check: Check;
  spec: SpecKind;
  // The Swagger tag: the module's table's, when it has one
  tag: string;
}

/** A file to create, or text to add to a file that may already exist. */
export interface ScaffoldFile {
  path: string;
  content: string;
  // Added to the end of an existing file, with `imports` added on top
  append?: { imports: string[] };
}

const fieldTypes: FieldType[] = [
  "string",
  "number",
  "int",
  "boolean",
  "date",
  "uuid",
];

const camelCase = /^[a-z][a-zA-Z0-9]*$/;

export const pascal = (name: string): string =>
  name.charAt(0).toUpperCase() + name.slice(1);

/** `name:string,qty?:int` as fields. */
export const parseFields = (spec: string): Field[] =>
  spec
    .split(",")
    .map((each) => each.trim())
    .filter((each) => each.length > 0)
    .map((each) => {
      const [rawName = "", rawType = "string"] = each.split(":");
      const optional = rawName.endsWith("?");
      const name = optional ? rawName.slice(0, -1) : rawName;
      if (!camelCase.test(name)) throw new Error(`Campo inválido: ${each}`);
      const type = fieldTypes.find((known) => known === rawType);
      if (!type) throw new Error(`Tipo inválido em ${each}: ${rawType}`);
      return { name, type, optional };
    });

/** The `:params` of a route, in order. */
export const routeParams = (route: string): string[] =>
  [...route.matchAll(/:(\w+)/g)].map((match) => match[1] ?? "");

type ParamType = "uuid" | "date" | "string";

const paramType = (param: string): ParamType => {
  if (param === "id" || param.endsWith("Id")) return "uuid";
  if (param === "date") return "date";
  return "string";
};

const paramSchema: Record<ParamType, string> = {
  uuid: "UUID",
  date: "BusinessDate",
  string: "z.string().min(1)",
};

const fieldSchema = ({ type, optional }: Field): string => {
  const base: Record<FieldType, string> = {
    string: "z.string().trim().min(1)",
    number: "z.number()",
    int: "z.number().int()",
    boolean: "z.boolean()",
    date: "BusinessDate",
    uuid: "UUID",
  };
  return optional
    ? `${base[type]}.nullish().transform((value) => value ?? null)`
    : base[type];
};

// The contracts' own names for days and ids
const contractField = (field: Field): string =>
  fieldSchema(field).replace(/^BusinessDate|^UUID/, (name) =>
    name === "UUID" ? "Id" : name,
  );

// What a spec sends: valid, then one value each schema refuses
const sampleField: Record<FieldType, string> = {
  string: '"texto"',
  number: "1",
  int: "1",
  boolean: "true",
  date: '"2026-10-20"',
  uuid: "createTestId(TableNameEnum.None, 1)",
};
const invalidField: Partial<Record<FieldType, string>> = {
  string: '" "',
  number: "Number.NaN",
  int: "1.5",
  date: '"hoje"',
  uuid: '"x"',
};
const sampleParam: Record<ParamType, string> = {
  uuid: "createTestId(TableNameEnum.None, 1)",
  date: '"2026-10-20"',
  string: '"texto"',
};
const urlParam: Record<ParamType, string> = {
  uuid: "99999999-0000-0000-0000-000000000001",
  date: "2026-10-20",
  string: "texto",
};

const imports = (lines: string[]): string => [...new Set(lines)].join("\n");

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** The import lines a file lacks: a named import keeps only the names the
 * file doesn't import from that module yet, so merging them can't repeat
 * one. */
export const missingImports = (current: string, lines: string[]): string[] =>
  lines.flatMap((line) => {
    const named = /^import \{ (.+) \} from "(.+)";$/.exec(line);
    if (!named) return current.includes(line) ? [] : [line];
    const [, names = "", from = ""] = named;
    const imported = [
      ...current.matchAll(
        new RegExp(`import \\{([^}]*)\\} from "${escapeRegExp(from)}"`, "g"),
      ),
    ].flatMap(([, list = ""]) => list.split(",").map((name) => name.trim()));
    const missing = names
      .split(",")
      .map((name) => name.trim())
      .filter((name) => !imported.includes(name));
    return missing.length
      ? [`import { ${missing.join(", ")} } from "${from}";`]
      : [];
  });

/** The names a use case's files use. */
export const namesOf = ({
  useCase,
  kind,
}: Pick<ScaffoldOptions, "useCase" | "kind">) => {
  const name = pascal(useCase);
  return {
    name,
    // The use case's class
    className: kind === "command" ? name : `${name}Query`,
    input: `${name}Input`,
    // The contract: what the route takes (a command) or answers (a query)
    contract: kind === "command" ? `${name}Request` : `${name}Response`,
    view: `${name}View`,
    folder: kind === "command" ? "commands" : "queries",
  };
};

// The input's schema: its route parameters, its body's input (a command's)
// and who asks (a command's)
const inputSchema = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const isCommand = options.kind === "command";
  const fields = [
    ...routeParams(options.route).map(
      (param) => `  ${param}: ${paramSchema[paramType(param)]},`,
    ),
    ...(isCommand && options.fields.length
      ? [`  ${options.useCase}: ${names.input},`]
      : []),
    ...(isCommand
      ? ["  // The user who asks", "  requesterId: given<string>(),"]
      : []),
  ];
  return `const Input = z.object({
${fields.join("\n")}
});
type Input = z.output<typeof Input>;
`;
};

const useCaseImports = (options: ScaffoldOptions): string[] => {
  const names = namesOf(options);
  const params = routeParams(options.route).map(paramType);
  const hasInput = params.length > 0 || options.kind === "command";
  return [
    ...(params.includes("uuid")
      ? ['import { UUID } from "@elvis8899/kit-server";']
      : []),
    ...(params.includes("date")
      ? ['import { BusinessDate } from "@shared/utils/domain/businessDate";']
      : []),
    ...(hasInput ? ['import { z } from "zod";'] : []),
    ...(options.kind === "command" && options.fields.length
      ? [
          `import { ${names.input} } from "@modules/${options.module}/domain/${options.module}.entity";`,
        ]
      : []),
    'import { FPF, RTE } from "@elvis8899/kit-server";',
  ];
};

const commandFile = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  return `${imports([
    ...useCaseImports(options),
    'import { Command, given } from "@elvis8899/kit-server";',
  ])}

${inputSchema(options)}
export class ${names.className} extends Command(Input) {
  protected pipeline(command: Input) {
    return FPF.pipe(
        RTE.right(command),

        //Look the records up, apply the rules (RTE.chainEitherK), store
        //them (perform(this.xRepository).save(…)), then tell the screens
        //that show what changed:
        //RTE.tap(() => changedRTE({ resource: Resource.…, key })), the
        //resource added to Resource and the frontend's RESOURCE (changedRTE
        //is in @shared/domainEventPublisher/resourceChanged.event)
        RTE.asUnit,
    );
  }
}
`;
};

const queryFile = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const hasInput = routeParams(options.route).length > 0;
  return `${imports([
    ...useCaseImports(options),
    `import { ${names.view} } from "@modules/${options.module}/domain/${options.module}Views";`,
    'import { Query } from "@elvis8899/kit-server";',
  ])}
${hasInput ? `\n${inputSchema(options)}` : ""}
export class ${names.className} extends Query(${hasInput ? "Input" : ""})<${names.view}> {
  protected pipeline(${hasInput ? "query: Input" : ""}) {
    return FPF.pipe(
        RTE.right(${hasInput ? "query" : "{}"}),

        //Read the records (perform(this.xRepository)…), then build the view
        RTE.map((): ${names.view} => ({})),
    );
  }
}
`;
};

/** The use case's entry in its module's bindRoutes table
 * (`<module>.bindings.ts`): Swagger's text, its roles and the use case
 * its call runs. */
export const bindingEntry = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const params = routeParams(options.route);
  const isCommand = options.kind === "command";
  const hasBody = isCommand && options.fields.length > 0;
  const call = [
    ...(params.length ? [`params: { ${params.join(", ")} }`] : []),
    ...(hasBody ? [`body: ${options.useCase}`] : []),
  ];
  const args = isCommand
    ? `(${call.length ? `{ ${call.join(", ")} }` : "_"}, { user })`
    : call.length
      ? `({ ${call.join(", ")} })`
      : "()";
  const input = [
    ...params,
    ...(hasBody ? [options.useCase] : []),
    ...(isCommand ? ["requesterId: user.sub"] : []),
  ].join(", ");
  return [
    `  ${options.useCase}: {`,
    `    summary: "${names.name}",`,
    ...(options.check === "roles" ? ["    roles: [UserRole.Admin],"] : []),
    ...(isCommand ? ['    responses: { default: "Feito." },'] : []),
    `    run: bind(${names.className}${input ? `, ${args} => ({ ${input} })` : ""}),`,
    "  },",
  ].join("\n");
};

// What a binding entry names
const bindingImports = (options: ScaffoldOptions): string[] => {
  const names = namesOf(options);
  return [
    `import { ${names.className} } from "@modules/${options.module}/${names.folder}/${options.useCase}.${options.kind}";`,
    'import { bind } from "@elvis8899/kit-server";',
    ...(options.check === "roles"
      ? [
          'import { UserRole } from "@library/contracts";',
          'import "@modules/auth/checks/bindingOptions";',
        ]
      : []),
  ];
};

/** The module's bindRoutes table with the use case's entry, started when
 * the module has none (then the module lists it: `registerInModule`). */
export const registerBinding = (
  bindingsFile: string | null,
  options: ScaffoldOptions,
): string => {
  if (bindingsFile === null)
    return `${imports([
      `import { ${options.module}Routes } from "@library/contracts";`,
      ...bindingImports(options),
      'import { bindRoutes } from "@elvis8899/kit-server";',
    ])}

/** The ${options.module} module's routes. */
export const ${options.module}Bindings = bindRoutes("${options.tag}", ${options.module}Routes, {
${bindingEntry(options)}
});
`;
  const closing = bindingsFile.lastIndexOf("});");
  const missing = missingImports(bindingsFile, bindingImports(options));
  return `${missing.join("\n")}${missing.length ? "\n" : ""}${bindingsFile
    .slice(0, closing)
    .trimEnd()}\n${bindingEntry(options)}\n${bindingsFile.slice(closing)}`;
};

const sampleCall = (options: ScaffoldOptions, invalid: boolean): string => {
  const params = routeParams(options.route);
  const invalidParam = invalid && params.length > 0;
  const firstInvalidField = options.fields.find(
    (field) => invalidField[field.type] !== undefined,
  );
  const args = [
    ...params.map(
      (param, index) =>
        `${param}: ${
          invalidParam && index === 0
            ? paramType(param) === "string"
              ? '""'
              : '"inválido"'
            : sampleParam[paramType(param)]
        }`,
    ),
    ...(options.fields.length
      ? [
          `${options.useCase}: { ${options.fields
            .map((field) =>
              invalid && !invalidParam && field === firstInvalidField
                ? `${field.name}: ${invalidField[field.type] ?? ""}`
                : `${field.name}: ${sampleField[field.type]}`,
            )
            .join(", ")} }`,
        ]
      : []),
    ...(options.kind === "command" ? ["requesterId"] : []),
  ];
  return args.length ? `{ ${args.join(", ")} }` : "";
};

const canBeInvalid = (options: ScaffoldOptions): boolean =>
  routeParams(options.route).length > 0 ||
  options.fields.some((field) => invalidField[field.type] !== undefined);

const unitSpecFile = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const isCommand = options.kind === "command";
  const usesIds =
    isCommand ||
    routeParams(options.route).some((param) => paramType(param) === "uuid") ||
    options.fields.some((field) => field.type === "uuid");
  const invalid = canBeInvalid(options);
  return `${imports([
    `import { ${names.className} } from "@modules/${options.module}/${names.folder}/${options.useCase}.${options.kind}";`,
    ...(invalid ? ['import { HttpError } from "@elvis8899/kit-server";'] : []),
    ...(usesIds
      ? ['import { createTestId, TableNameEnum } from "@test/util/defaultIds";']
      : []),
    'import { useHandlerModule } from "@test/util/handlerModule";',
  ])}
${isCommand ? "\nconst requesterId = createTestId(TableNameEnum.User, 1);\n" : ""}
describe("[Unit] ${names.name}", () => {
  const ctx = useHandlerModule(
    { providers: [${names.className}] },
    (get) => ({ useCase: get(${names.className}) }),
  );

  it("Should ${isCommand ? "do it" : "answer the view"}", async () => {
    await expect(
      ctx.useCase.execute(${sampleCall(options, false)}),
    ).resolves.${isCommand ? "toBeUndefined()" : "toEqual({})"};
  });
${
  invalid
    ? `
  it("Should refuse invalid input", async () => {
    await expect(
      ctx.useCase.execute(${sampleCall(options, true)}),
    ).rejects.toThrow(HttpError);
  });
`
    : ""
}});
`;
};

const e2eSpecFile = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const params = routeParams(options.route).map(
    (param) => `${param}: "${urlParam[paramType(param)]}"`,
  );
  const body = options.fields.map((field) =>
    field.type === "uuid"
      ? `${field.name}: "${urlParam.uuid}"`
      : `${field.name}: ${sampleField[field.type]}`,
  );
  const request = [
    ...(params.length ? [`params: { ${params.join(", ")} }`] : []),
    ...(body.length ? [`body: { ${body.join(", ")} }`] : []),
  ];
  const sent = request.length ? `, { ${request.join(", ")} }` : "";
  return `import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { useE2eApp } from "@test/util/e2eApp";

const authCheck = new MockAuthCheckBuilder();
const e2e = useE2eApp({ authCheck, resetEachTest: true });

describe("[e2e] ${options.method.toUpperCase()} /v1/${options.route}", () => {
  it("Should answer ${names.name}", async () => {
    // The route's status, its answer read with its contract
    const answer = await e2e.api.${options.method}("${options.route}"${sent});

    expect(answer).${options.kind === "command" ? "toBeUndefined()" : "toEqual({})"};
  });
});
`;
};

// The contracts package, from the backend's folder
const contracts = "../packages/contracts/src";

/** The contract appended to the module's schemas, and the module's
 * schemas exported by the package when they're new. */
const contractFiles = (
  options: ScaffoldOptions,
  schema: string,
  fields: Field[],
): ScaffoldFile[] => {
  const names = namesOf(options);
  const common = [
    ...(fields.some((field) => field.type === "date") ? ["BusinessDate"] : []),
    ...(fields.some((field) => field.type === "uuid") ? ["Id"] : []),
  ];
  return [
    {
      path: `${contracts}/${options.module}/schemas.ts`,
      content: `
export const ${names.contract} = contract(${schema}, { id: "${names.contract}" });
export type ${names.contract} = z.input<typeof ${names.contract}>;
`,
      append: {
        imports: [
          'import { z } from "zod";',
          ...(common.length
            ? [`import { ${common.join(", ")} } from "../common.js";`]
            : []),
          'import { contract } from "@elvis8899/kit-routes";',
        ],
      },
    },
    {
      path: `${contracts}/index.ts`,
      content: "",
      append: {
        imports: [`export * from "./${options.module}/schemas.js";`],
      },
    },
  ];
};

/** What the module's existing files get. */
const additions = (options: ScaffoldOptions): ScaffoldFile[] => {
  const names = namesOf(options);
  const base = `src/modules/${options.module}`;
  if (options.kind === "command")
    return options.fields.length
      ? [
          ...contractFiles(
            options,
            `z.object({
${options.fields.map((field) => `  ${field.name}: ${contractField(field)},`).join("\n")}
})`,
            options.fields,
          ),
          {
            path: `${base}/domain/${options.module}.entity.ts`,
            content: `
export const ${names.input} = ${names.contract};
export type ${names.input} = z.output<typeof ${names.contract}>;
`,
            append: {
              imports: [
                `import { ${names.contract} } from "@library/contracts";`,
                'import { z } from "zod";',
              ],
            },
          },
        ]
      : [];
  return [
    {
      path: `${base}/domain/${options.module}Views.ts`,
      content: `
// What ${names.name} answers
export type ${names.view} = Record<string, never>;
`,
      append: { imports: [] },
    },
    // Its fields promise ${names.view}'s
    ...contractFiles(options, "z.object({})", []),
  ];
};

/** Every file the use case gets, new ones and additions. */
export const scaffoldFiles = (options: ScaffoldOptions): ScaffoldFile[] => {
  const names = namesOf(options);
  const folder = `src/modules/${options.module}/${names.folder}`;
  const spec: Record<SpecKind, ScaffoldFile[]> = {
    unit: [
      {
        path: `test/modules/${options.module}/${options.useCase}.${options.kind}.unit-spec.ts`,
        content: unitSpecFile(options),
      },
    ],
    e2e: [
      {
        path: `test/modules/${options.module}/${options.useCase}.routes.e2e-spec.ts`,
        content: e2eSpecFile(options),
      },
    ],
    none: [],
  };
  return [
    {
      path: `${folder}/${options.useCase}.${options.kind}.ts`,
      content:
        options.kind === "command" ? commandFile(options) : queryFile(options),
    },
    ...additions(options),
    ...spec[options.spec],
  ];
};

/** The use case's route in its module's table: its body (a command's
 * fields) or its answer (a query's contract). */
export const routeEntry = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const spec =
    options.kind === "query"
      ? `answers: ${names.contract}`
      : options.fields.length
        ? `body: ${names.contract}`
        : "";
  return `  ${options.useCase}: route.${options.method}("${options.route}", { ${spec} }),`;
};

/** The module's route table with the new route, started when the module
 * has none, and whether it's new (then the package must export it and
 * apiRoutes.ts join it). */
export const registerRoute = (
  routesFile: string | null,
  options: ScaffoldOptions,
): { content: string; created: boolean } => {
  const names = namesOf(options);
  const usesContract = options.kind === "query" || options.fields.length > 0;
  const contractImport = usesContract
    ? [`import { ${names.contract} } from "./schemas.js";`]
    : [];
  if (routesFile === null)
    return {
      created: true,
      content: `${['import { route } from "@elvis8899/kit-routes";', ...contractImport].join("\n")}

/** The ${options.module} module's routes. */
export const ${options.module}Routes = {
${routeEntry(options)}
};
`,
    };
  const closing = routesFile.lastIndexOf("};");
  const missing = missingImports(routesFile, contractImport);
  return {
    created: false,
    content: `${missing.join("\n")}${missing.length ? "\n" : ""}${routesFile
      .slice(0, closing)
      .trimEnd()}\n${routeEntry(options)}\n${routesFile.slice(closing)}`,
  };
};

/** apiRoutes.ts with a new module's table joined, or null when its
 * apiRouteTables isn't there. */
export const registerTable = (
  apiRoutesFile: string,
  options: ScaffoldOptions,
): string | null => {
  const table = `${options.module}Routes`;
  const opening = apiRoutesFile.indexOf("export const apiRouteTables = {");
  const closing = opening < 0 ? -1 : apiRoutesFile.indexOf("};", opening);
  if (closing < 0) return null;
  return `import { ${table} } from "./${options.module}/routes.js";
${apiRoutesFile.slice(0, closing).trimEnd()}
  ${options.module}: ${table},
${apiRoutesFile.slice(closing)}`;
};

/** A module's file, `<module>.module.ts`, started with the use case and
 * the routes' table (`defineModule`). */
export const startModule = (options: ScaffoldOptions): string => {
  const names = namesOf(options);
  const useCases = options.kind === "command" ? "commands" : "queries";
  return `${imports([
    `import { ${names.className} } from "@modules/${options.module}/${names.folder}/${options.useCase}.${options.kind}";`,
    `import { ${options.module}Bindings } from "@modules/${options.module}/${options.module}.bindings";`,
    'import { defineModule } from "@elvis8899/kit-server";',
  ])}

const ${useCases} = [${names.className}];

export const ${options.module}Module = defineModule({
  name: "${options.module}",
  providers: [...${useCases}],
  routes: ${options.module}Bindings,
});
`;
};

/** The module's file with the new use case in its array and its import on
 * top, and the routes' table it just started among its routes; null when
 * its array or its defineModule isn't there. */
export const registerInModule = (
  moduleFile: string,
  options: ScaffoldOptions,
  tableStarted: boolean,
): string | null => {
  const names = namesOf(options);
  const useCases = options.kind === "command" ? "commands" : "queries";
  // Before the array's closing bracket; prettier lays it out afterwards
  const opening = moduleFile.search(
    new RegExp(`const ${useCases}(: [^=]+)? = \\[`),
  );
  const closing = opening < 0 ? -1 : moduleFile.indexOf("];", opening);
  if (closing < 0) return null;
  const before = moduleFile.slice(0, closing).trimEnd();
  const separator = before.endsWith("[") || before.endsWith(",") ? "" : ",";
  const folder = `@modules/${options.module}/${names.folder}/${options.useCase}`;
  const registered = `import { ${names.className} } from "${folder}.${options.kind}";
${before}${separator} ${names.className}${moduleFile.slice(closing)}`;
  if (!tableStarted) return registered;
  // Its routes, before defineModule's closing brace
  const defining = registered.indexOf("defineModule({");
  const ending = defining < 0 ? -1 : registered.indexOf("});", defining);
  if (ending < 0) return null;
  const table = `${options.module}Bindings`;
  return `import { ${table} } from "@modules/${options.module}/${options.module}.bindings";
${registered.slice(0, ending).trimEnd()}
  routes: ${table},
${registered.slice(ending)}`;
};

/** app.modules.ts with a module just started among the app's modules, or
 * null when its appModules isn't there. */
export const registerInAppModules = (
  appModulesFile: string,
  options: ScaffoldOptions,
): string | null => {
  const module = `${options.module}Module`;
  const opening = appModulesFile.indexOf("export const appModules");
  const closing = opening < 0 ? -1 : appModulesFile.indexOf("];", opening);
  if (closing < 0) return null;
  return `import { ${module} } from "@modules/${options.module}/${options.module}.module";
${appModulesFile.slice(0, closing).trimEnd()}
  ${module},
${appModulesFile.slice(closing)}`;
};
