import {
  bindingEntry,
  missingImports,
  parseFields,
  registerBinding,
  registerInAppModules,
  registerInModule,
  registerRoute,
  registerTable,
  routeEntry,
  routeParams,
  scaffoldFiles,
  ScaffoldOptions,
  startModule,
} from "@scripts/scaffold/templates";

const command: ScaffoldOptions = {
  module: "wood",
  useCase: "startWoodBatch",
  kind: "command",
  route: "wood/batches/:id/start",
  method: "post",
  fields: parseFields("date:date,note?:string,machineId?:uuid"),
  check: "auth",
  spec: "unit",
  tag: "Madeira da seção",
};

const contentOf = (options: ScaffoldOptions, path: string): string =>
  scaffoldFiles(options).find((file) => file.path === path)?.content ?? "";

describe("[Unit] scaffold", () => {
  it("Should read fields and route params", () => {
    expect(parseFields("name:string, qty?:int,")).toEqual([
      { name: "name", type: "string", optional: false },
      { name: "qty", type: "int", optional: true },
    ]);
    expect(() => parseFields("qty:decimal")).toThrow();
    expect(() => parseFields("Qty:int")).toThrow();
    expect(routeParams(command.route)).toEqual(["id"]);
  });

  it("Should write a command's files, and add its contract and input to the module's", () => {
    expect(
      scaffoldFiles(command).map(({ path, append }) => [path, !!append]),
    ).toEqual([
      ["src/modules/wood/commands/startWoodBatch.command.ts", false],
      ["../packages/contracts/src/wood/schemas.ts", true],
      ["../packages/contracts/src/index.ts", true],
      ["src/modules/wood/domain/wood.entity.ts", true],
      ["test/modules/wood/startWoodBatch.command.unit-spec.ts", false],
    ]);
    const useCase = contentOf(
      command,
      "src/modules/wood/commands/startWoodBatch.command.ts",
    );
    expect(useCase).toContain("id: UUID,");
    expect(useCase).toContain("startWoodBatch: StartWoodBatchInput,");
    expect(useCase).toContain("requesterId: given<string>(),");
    expect(useCase).toContain(
      "export class StartWoodBatch extends Command(Input) {",
    );
    const binding = bindingEntry(command);
    expect(binding).not.toContain("roles");
    expect(binding).toContain(
      "run: bind(StartWoodBatch, ({ params: { id }, body: startWoodBatch }, { user }) => ({ id, startWoodBatch, requesterId: user.sub })),",
    );
    const schemas = scaffoldFiles(command).find(
      ({ path }) => path === "../packages/contracts/src/wood/schemas.ts",
    );
    expect(schemas?.content).toContain("date: BusinessDate,");
    expect(schemas?.content).toContain(
      "note: z.string().trim().min(1).nullish()",
    );
    expect(schemas?.content).toContain("machineId: Id.nullish()");
    expect(schemas?.append?.imports).toContain(
      'import { BusinessDate, Id } from "../common.js";',
    );
    expect(
      contentOf(command, "src/modules/wood/domain/wood.entity.ts"),
    ).toContain("export const StartWoodBatchInput = StartWoodBatchRequest;");
  });

  it("Should write a query with its view, and the spec asked for", () => {
    const query: ScaffoldOptions = {
      ...command,
      useCase: "woodStock",
      kind: "query",
      route: "wood/stock",
      method: "get",
      fields: [],
      check: "roles",
      spec: "e2e",
    };
    expect(scaffoldFiles(query).map(({ path }) => path)).toEqual([
      "src/modules/wood/queries/woodStock.query.ts",
      "src/modules/wood/domain/woodViews.ts",
      "../packages/contracts/src/wood/schemas.ts",
      "../packages/contracts/src/index.ts",
      "test/modules/wood/woodStock.routes.e2e-spec.ts",
    ]);
    expect(
      contentOf(query, "src/modules/wood/queries/woodStock.query.ts"),
    ).toContain("export class WoodStockQuery extends Query()<WoodStockView> {");
    expect(bindingEntry(query)).toContain("roles: [UserRole.Admin],");
    expect(bindingEntry(query)).toContain("run: bind(WoodStockQuery),");
    const e2eSpec = contentOf(
      query,
      "test/modules/wood/woodStock.routes.e2e-spec.ts",
    );
    expect(e2eSpec).toContain("useE2eApp({ authCheck, resetEachTest: true })");
    expect(e2eSpec).toContain(
      'const answer = await e2e.api.get("wood/stock");',
    );
    expect(e2eSpec).not.toContain("resetDatabase");
    expect(
      contentOf(
        { ...command, spec: "e2e" },
        "test/modules/wood/startWoodBatch.routes.e2e-spec.ts",
      ),
    ).toContain(
      'const answer = await e2e.api.post("wood/batches/:id/start", { params: { id: "99999999-0000-0000-0000-000000000001" }, body: { date: "2026-10-20", note: "texto", machineId: "99999999-0000-0000-0000-000000000001" } });',
    );
    expect(scaffoldFiles({ ...query, spec: "none" })).toHaveLength(4);
  });

  it("Should import only the names a file lacks", () => {
    const file = `import { z } from "zod";
import {
  BusinessDate,
  Timestamp,
} from "../common.js";
`;
    expect(
      missingImports(file, [
        'import { z } from "zod";',
        'import { BusinessDate, Id } from "../common.js";',
        'import { contract } from "../registry.js";',
        'export * from "./wood/schemas.js";',
      ]),
    ).toEqual([
      'import { Id } from "../common.js";',
      'import { contract } from "../registry.js";',
      'export * from "./wood/schemas.js";',
    ]);
    expect(
      missingImports('export * from "./wood/schemas.js";\n', [
        'export * from "./wood/schemas.js";',
      ]),
    ).toEqual([]);
  });

  it("Should add the binding to the module's table, starting one when there's none", () => {
    const started = registerBinding(null, command);
    expect(started).toContain(
      'export const woodBindings = bindRoutes("Madeira da seção", woodRoutes, {',
    );
    expect(started).toContain(
      'import { bindRoutes } from "@elvis8899/kit-server";',
    );
    const table = `import { woodRoutes } from "@library/contracts";

export const woodBindings = bindRoutes("Madeira da seção", woodRoutes, {
  other: { summary: "Other", run: bind(OtherQuery) },
});
`;
    const added = registerBinding(table, { ...command, check: "roles" });
    expect(added).toMatch(
      /^import \{ StartWoodBatch \} from "@modules\/wood\/commands\/startWoodBatch\.command";\nimport \{ bind \} from "@elvis8899\/kit-server";\nimport \{ UserRole \}/,
    );
    expect(added)
      .toContain(`  other: { summary: "Other", run: bind(OtherQuery) },
  startWoodBatch: {`);
    expect(added.trimEnd().endsWith("});")).toBe(true);
  });

  it("Should register the use case in the module", () => {
    const module = `const commands = [AddWood];
const queries: Provider[] = [];

export const woodModule = defineModule({
  name: "wood",
  providers: [...commands, ...queries],
});
`;
    const registered = registerInModule(module, command, false) ?? "";
    expect(registered).toContain("const commands = [AddWood, StartWoodBatch];");
    expect(registered).toMatch(
      /^import \{ StartWoodBatch \} from "@modules\/wood\/commands\/startWoodBatch\.command";/,
    );
    expect(registered).not.toContain("routes:");
    expect(
      registerInModule(module, { ...command, kind: "query" }, false),
    ).toContain("const queries: Provider[] = [ StartWoodBatchQuery];");
    expect(registerInModule("const queries = [];", command, false)).toBeNull();
  });

  it("Should join a table it just started to the module's routes", () => {
    const module = `const commands = [AddWood];

export const woodModule = defineModule({
  name: "wood",
  providers: [...commands],
});
`;
    const joined = registerInModule(module, command, true) ?? "";

    expect(joined).toMatch(
      /^import \{ woodBindings \} from "@modules\/wood\/wood\.bindings";/,
    );
    expect(joined).toContain(
      "  providers: [...commands],\n  routes: woodBindings,\n});",
    );
    expect(
      registerInModule("const commands = [AddWood];", command, true),
    ).toBeNull();
  });

  it("Should start a module, and join it to the app's modules", () => {
    const started = startModule(command);
    expect(started).toContain("const commands = [StartWoodBatch];");
    expect(started).toContain(`export const woodModule = defineModule({
  name: "wood",
  providers: [...commands],
  routes: woodBindings,
});`);
    expect(startModule({ ...command, kind: "query" })).toContain(
      "const queries = [StartWoodBatchQuery];",
    );

    const appModules = `import { AppModule } from "@elvis8899/kit-server";

export const appModules: readonly AppModule[] = [
  authModule,
];
`;
    const joined = registerInAppModules(appModules, command) ?? "";

    expect(joined).toMatch(
      /^import \{ woodModule \} from "@modules\/wood\/wood\.module";/,
    );
    expect(joined).toContain("  authModule,\n  woodModule,\n];");
    expect(registerInAppModules("const modules = [];", command)).toBeNull();
  });

  it("Should add the route to the module's table, starting one when there's none", () => {
    expect(routeEntry(command)).toBe(
      '  startWoodBatch: route.post("wood/batches/:id/start", { body: StartWoodBatchRequest }),',
    );
    expect(routeEntry({ ...command, fields: [] })).toContain(", {  }),");
    expect(routeEntry({ ...command, kind: "query" })).toContain(
      "{ answers: StartWoodBatchResponse }",
    );

    const table = `import { route } from "../routes.js";
import { A } from "./schemas.js";

export const woodRoutes = {
  a: route.get("a", { answers: A }),
};
`;
    const added = registerRoute(table, command);
    expect(added.created).toBe(false);
    expect(added.content).toMatch(
      /^import \{ StartWoodBatchRequest \} from "\.\/schemas\.js";\n/,
    );
    expect(added.content).toContain(
      `  a: route.get("a", { answers: A }),\n${routeEntry(command)}\n};`,
    );
    expect(
      registerRoute(table, { ...command, fields: [] }).content,
    ).not.toContain("StartWoodBatchRequest");

    const started = registerRoute(null, command);
    expect(started.created).toBe(true);
    expect(started.content).toContain("export const woodRoutes = {");
    expect(started.content).toContain(routeEntry(command));
  });

  it("Should join a new module's table in apiRoutes.ts", () => {
    const apiRoutes = `import { aRoutes } from "./a/routes.js";

export const apiRouteTables = {
  a: aRoutes,
};
`;
    const joined = registerTable(apiRoutes, command) ?? "";
    expect(joined).toMatch(
      /^import \{ woodRoutes \} from "\.\/wood\/routes\.js";/,
    );
    expect(joined).toContain("  a: aRoutes,\n  wood: woodRoutes,\n};");
    expect(registerTable("export const x = {};", command)).toBeNull();
  });
});
