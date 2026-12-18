import { readdirSync } from "node:fs";
import {
  sourceFiles,
  withoutComments,
  type SourceFile,
} from "./sourceFiles.js";

/** The crossings an app still allows, each with why. */
export interface AllowedCrossings {
  /** Ports another module takes whole: `"auth -> user"`, or `"* ->
   * counter"` for one any module may take. */
  ports?: Readonly<Record<string, string>>;
  /** Tables another module names: `"consumable -> stockMovement"`. */
  tables?: Readonly<Record<string, string>>;
  /** Imports left out of the cycle check: `"a -> b"`. */
  imports?: Readonly<Record<string, string>>;
}

/** Where `moduleSeamProblems` looks, and what the app says of it. */
export interface ModuleSeamOptions {
  /** The modules' folder, one folder each, from the folder the specs run
   * in (or absolute): `"src/modules"`. */
  modules: string;
  /** The Prisma schema's folder, a file per module: `"prisma/schema"`. */
  schema: string;
  /** Who owns the tables of a schema file not named for its module
   * (`{ "furniture.prisma": "production" }`), or a single model
   * (`{ Attendance: "attendance" }`). */
  owners?: Readonly<Record<string, string>>;
  allowed?: AllowedCrossings;
  /** The modules every other one may use freely: `["shared"]`. */
  shared?: readonly string[];
  /** The import alias of `modules`: `"@modules"`. */
  alias?: string;
  /** What the sources call a Prisma client, whose delegates are the
   * tables: `["prisma", "tx", "db"]`. */
  clients?: readonly string[];
  /** A repository port's path in its module, without extension, which
   * only its own module imports. */
  port?: RegExp;
  /** What a module gives the others to read and write its tables through
   * (its Reads, its Writes, its port binding), by its path in the module:
   * an import of one closes no cycle, as two modules may read through each
   * other's. */
  seam?: RegExp;
  /** The files whose imports close no cycle, by their path under
   * `modules`: the fakes, which write through other modules' fakes. */
  fake?: RegExp;
}

/** A module's import of another, as a file writes it. */
interface ModuleImport {
  from: string;
  to: string;
  /** What it imports, its path in that module. */
  target: string;
  file: string;
}

// The shortest way from a module back to itself, by its imports
const cycleFrom = (
  start: string,
  imports: readonly ModuleImport[],
): readonly ModuleImport[] | undefined => {
  const seen = new Set<string>();
  let ways: { at: string; taken: readonly ModuleImport[] }[] = [
    { at: start, taken: [] },
  ];
  while (ways.length > 0) {
    const next: typeof ways = [];
    for (const { at, taken } of ways)
      for (const step of imports.filter(({ from }) => from === at)) {
        if (step.to === start) return [...taken, step];
        if (seen.has(step.to)) continue;
        seen.add(step.to);
        next.push({ at: step.to, taken: [...taken, step] });
      }
    ways = next;
  }
  return undefined;
};

/** A list of exceptions, and which of them some crossing needed. */
const exceptionsIn = (
  list: string,
  exceptions: Readonly<Record<string, string>> = {},
) => {
  const used = new Set<string>();
  return {
    allow: (...names: readonly string[]): boolean => {
      const name = names.find((each) => each in exceptions);
      if (name !== undefined) used.add(name);
      return name !== undefined;
    },
    unneeded: (): string[] =>
      Object.keys(exceptions)
        .filter((name) => !used.has(name))
        .map((name) => `"${name}" is in \`${list}\`, but nothing needs it`),
  };
};

/**
 * Each module owns its tables and is reached through its seams. No module
 *
 * - imports another's repository port: it reads through the owner's Reads
 *   and writes in its own transaction through the owner's Writes;
 * - names another's table on a Prisma client (`tx.user.update`): a table's
 *   owner is the module its schema file is named for, unless `owners` says
 *   otherwise. Raw SQL isn't read;
 * - imports another that imports it back, however far round: a cycle is
 *   cut by moving the shared piece to the module both use, a row's schema
 *   to its owner, or a query over several modules to one above them.
 *
 * The sources are read as text, so their layout is the options', the
 * seed's by default. `moduleBoundaries` holds what the container builds to
 * each module's `uses`; this, what its files import and write. The
 * problems, an exception nothing needs any more among them, none when the
 * app holds:
 *
 *   expect(moduleSeamProblems({
 *     modules: "src/modules",
 *     schema: "prisma/schema",
 *     allowed: { ports: { "auth -> user": "a login writes its account" } },
 *   })).toEqual([]);
 */
export const moduleSeamProblems = ({
  modules: dir,
  schema,
  owners = {},
  allowed = {},
  shared = ["shared"],
  alias = "@modules",
  clients = ["prisma", "tx", "db"],
  port = /^database\/\w+\.repository\.port$/,
  seam = /^database\/\w+(?:Reads|Writes|\.ports)$/,
  fake = /\/fake[^/]*$/,
}: ModuleSeamOptions): string[] => {
  const modules = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !shared.includes(entry.name))
    .map(({ name }) => name)
    .sort();
  const files = modules.map((module) => ({
    module,
    sources: sourceFiles(`${dir}/${module}`, ".ts").map(
      ({ path, text }): SourceFile => ({
        path: `${module}/${path}`,
        text: withoutComments(text),
      }),
    ),
  }));
  const ports = exceptionsIn("allowed.ports", allowed.ports);
  const tables = exceptionsIn("allowed.tables", allowed.tables);
  const cuts = exceptionsIn("allowed.imports", allowed.imports);
  const owned = exceptionsIn("owners", owners);

  const crossings = files.flatMap(({ module, sources }) =>
    sources.flatMap(({ path, text }) =>
      [...text.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)]
        .map(([, source = ""]) => source.split("/"))
        .filter(
          ([root, to = ""]) =>
            root === alias && to !== module && modules.includes(to),
        )
        .map(([, to = "", ...target]): ModuleImport => ({
          from: module,
          to,
          target: target.join("/").replace(/\.[jt]s$/, ""),
          file: path,
        })),
    ),
  );
  const portProblems = crossings
    .filter(
      ({ from, to, target }) =>
        port.test(target) && !ports.allow(`${from} -> ${to}`, `* -> ${to}`),
    )
    .map(
      ({ to, target, file }) =>
        `${file} imports ${to}'s repository port (${target}): read through its Reads, write through its Writes`,
    );

  const ownerOf = new Map(
    sourceFiles(schema, ".prisma").flatMap(({ path, text }) =>
      [...text.matchAll(/^model\s+(\w+)/gm)].map(([, model = ""]) => {
        owned.allow(model);
        owned.allow(path);
        return [
          model.charAt(0).toLowerCase() + model.slice(1),
          owners[model] ?? owners[path] ?? path.replace(/^.*\/|\.prisma$/g, ""),
        ];
      }),
    ),
  );
  const delegate = new RegExp(`\\b(?:${clients.join("|")})\\.(\\w+)\\b`, "g");
  const tableProblems = files.flatMap(({ module, sources }) =>
    sources.flatMap(({ path, text }) =>
      [
        ...new Set([...text.matchAll(delegate)].map(([, table = ""]) => table)),
      ].flatMap((table) => {
        const owner = ownerOf.get(table);
        return owner === undefined ||
          owner === module ||
          tables.allow(`${module} -> ${table}`)
          ? []
          : [
              `${path} names ${owner}'s table ${table}: go through its Reads or Writes`,
            ];
      }),
    ),
  );

  // Each module's imports of others that may close a cycle, the first file
  // with each
  const imports = crossings
    .filter(
      ({ from, to, target, file }) =>
        !seam.test(target) &&
        !fake.test(file) &&
        !cuts.allow(`${from} -> ${to}`),
    )
    .filter(
      ({ from, to }, index, all) =>
        all.findIndex((each) => each.from === from && each.to === to) === index,
    );
  // Each cycle once, from whichever of its modules comes first
  const cycles = new Map(
    modules
      .flatMap((module) => {
        const cycle = cycleFrom(module, imports);
        return cycle ? [cycle] : [];
      })
      .reverse()
      .map((cycle) => [
        cycle
          .map(({ from }) => from)
          .sort()
          .join(" "),
        cycle,
      ]),
  );

  return [
    ...(modules.length === 0 ? [`${dir} holds no module`] : []),
    ...(ownerOf.size === 0 ? [`${schema} holds no model`] : []),
    ...portProblems,
    ...tableProblems,
    ...[...cycles.values()]
      .reverse()
      .map(
        (cycle) =>
          `Modules import each other: ${cycle
            .map(({ from, to, file }) => `${from} -> ${to} (${file})`)
            .join(", ")}`,
      ),
    ...[ports, tables, cuts, owned].flatMap((list) => list.unneeded()),
  ];
};
