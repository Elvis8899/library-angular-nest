import { sourceFiles, withoutComments } from "./sourceFiles.js";

/** Where `uniqueIndexProblems` looks, and what the app says of it. */
export interface UniqueIndexOptions {
  /** The migrations' folder, from the folder the specs run in (or
   * absolute): `"prisma/migrations"`. */
  migrations: string;
  /** Where the repositories map indexes to errors: `"src/modules"`. */
  sources: string;
  /** The indexes no write can break, each with why (a fresh id, a number
   * counted in the write's transaction, a key only an upsert writes), so
   * they need no error. */
  unbreakable?: Readonly<Record<string, string>>;
  /** How a unique index or primary key is named, by which a misspelt one
   * in the sources is told: Prisma's `Model_field_key` by default. */
  names?: RegExp;
}

const identifier = String.raw`(?:"?\w+"?\.)?"?(\w+)"?`;
// What makes, renames or drops an index, with the table it's on
const statement = new RegExp(
  [
    String.raw`CREATE\s+UNIQUE\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?${identifier}\s+ON\s+(?:ONLY\s+)?${identifier}`,
    String.raw`(?:ALTER\s+INDEX|RENAME\s+CONSTRAINT)\s+(?:IF\s+EXISTS\s+)?${identifier}\s+(?:RENAME\s+)?TO\s+${identifier}`,
    String.raw`DROP\s+(?:INDEX|CONSTRAINT)\s+(?:CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?${identifier}`,
    String.raw`DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?${identifier}`,
    String.raw`(?:CREATE|ALTER)\s+TABLE\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?(?:ONLY\s+)?${identifier}`,
    String.raw`CONSTRAINT\s+${identifier}\s+(UNIQUE|PRIMARY\s+KEY)`,
  ].join("|"),
  "gi",
);

// The unique indexes and the primary keys the migrations leave, with their
// tables: a partial one (`WHERE`) as any other, which keeps its error when
// it takes a full one's name
const leftBy = (migrations: string) => {
  const unique = new Map<string, string>();
  const primary = new Map<string, string>();
  const both = [unique, primary];
  // The table a constraint is declared in: the last one named
  let table = "";
  for (const { text } of sourceFiles(migrations, ".sql"))
    for (const [
      ,
      created,
      on = "",
      renamed = "",
      to = "",
      dropped = "",
      droppedTable,
      named = table,
      declared,
      kind = "",
    ] of text.replace(/--.*$/gm, "").matchAll(statement)) {
      table = named;
      if (created !== undefined) unique.set(created, on);
      if (declared !== undefined)
        (/^unique$/i.test(kind) ? unique : primary).set(declared, table);
      for (const indexes of both) {
        const owner = indexes.get(renamed);
        if (owner !== undefined) indexes.set(to, owner);
        indexes.delete(renamed);
        indexes.delete(dropped);
        for (const [name, held] of indexes)
          if (held === droppedTable) indexes.delete(name);
      }
    }
  return { unique, primary };
};

/**
 * Every unique index the migrations leave has its domain error, or a write
 * that breaks it answers a 500: each one is named in the sources, quoted
 * (`indexesOf(keys, { email: "User_email_key" })`) or as a key
 * (`mapUniqueViolations({ User_email_key: … })`), or is listed as
 * `unbreakable`, with why. The other way round, each one the sources name
 * exists, since a misspelt name maps nothing, and each exception is still
 * needed. The migrations are read as text, in order, with what they drop
 * and rename; a partial unique index (`WHERE`) counts as any other, and one
 * that replaces a full one under its name keeps its error. The problems,
 * none when the app holds:
 *
 *   expect(uniqueIndexProblems({
 *     migrations: "prisma/migrations",
 *     sources: "src/modules",
 *     unbreakable: { Order_number_key: "counted in the write's transaction" },
 *   })).toEqual([]);
 */
export const uniqueIndexProblems = ({
  migrations,
  sources,
  unbreakable = {},
  names = /^[A-Z]\w*_p?key$/,
}: UniqueIndexOptions): string[] => {
  const { unique, primary } = leftBy(migrations);
  if (unique.size === 0)
    return [`${migrations}: no migration creates a unique index`];

  // Each index the sources name, and the first file that does
  const mapped = new Map<string, string>();
  for (const { path, text } of sourceFiles(sources, ".ts"))
    for (const [, quoted, key = ""] of withoutComments(text).matchAll(
      /["'`](\w+)["'`]|\b(\w+)\s*:/g,
    )) {
      const name = quoted ?? key;
      if (!mapped.has(name) && (unique.has(name) || names.test(name)))
        mapped.set(name, path);
    }

  return [
    ...[...unique.keys()]
      .filter((index) => !mapped.has(index) && !(index in unbreakable))
      .sort()
      .map(
        (index) =>
          `${index} has no error: map it (indexesOf, mapUniqueViolations), or say in \`unbreakable\` why no write breaks it`,
      ),
    ...[...mapped]
      .filter(([index]) => !unique.has(index) && !primary.has(index))
      .map(
        ([index, path]) =>
          `${index}, named in ${path}, isn't a unique index the migrations leave`,
      ),
    ...Object.keys(unbreakable).flatMap((index) => {
      const path = mapped.get(index);
      if (!unique.has(index))
        return [
          `${index}, in \`unbreakable\`, isn't a unique index the migrations leave`,
        ];
      return path === undefined
        ? []
        : [`${index} is in \`unbreakable\`, but ${path} maps it`];
    }),
  ];
};
