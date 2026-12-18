import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { moduleSeamProblems, type ModuleSeamOptions } from "./moduleSeams.js";

describe("moduleSeamProblems", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
  });

  const schemas = {
    "schema.prisma": `datasource db { provider = "postgresql" }`,
    "user.prisma": "model User {\n  id String\n}",
    "book.prisma": "model BookItem {\n  id String\n}\nmodel Shelf {\n}",
  };
  // The problems of an app with these files, by their path in its modules
  const problems = (
    files: Readonly<Record<string, string>>,
    options: Partial<ModuleSeamOptions> = {},
    schema: Readonly<Record<string, string>> = schemas,
  ) => {
    const dir = mkdtempSync(join(tmpdir(), "kit-seams-"));
    dirs.push(dir);
    const write = (folder: string, held: Readonly<Record<string, string>>) => {
      mkdirSync(join(dir, folder));
      for (const [path, text] of Object.entries(held)) {
        mkdirSync(join(dir, folder, path, ".."), { recursive: true });
        writeFileSync(join(dir, folder, path), text);
      }
    };
    write("modules", files);
    write("schema", schema);
    return moduleSeamProblems({
      modules: join(dir, "modules"),
      schema: join(dir, "schema"),
      ...options,
    });
  };
  const imports = (target: string) => `import { X } from "@modules/${target}";`;

  const userPort = imports("user/database/user.repository.port");
  const rentBook = "rental/commands/rentBook.command.ts";
  const portProblem =
    "rental/commands/rentBook.command.ts imports user's repository port (database/user.repository.port): read through its Reads, write through its Writes";

  it("Should find none where modules keep to each other's seams", () => {
    expect(
      problems({
        "user/database/realUser.repository.ts": `${userPort}\nprisma.user.findMany(); tx.unknown.create();`,
        "user/user.module.ts": imports("book/domain/book.entity"),
        "book/queries/books.query.ts": imports("user/database/userReads"),
        "book/domain/book.entity.ts": `// as ${userPort}\n/** tx.user.update() */\n${imports("shared/database/any.repository.port")}`,
        "shared/all.ts": `${userPort} db.user.findMany();`,
      }),
    ).toEqual([]);
  });

  it("Should name an import of another module's repository port, however it's written", () => {
    const files = {
      [rentBook]: userPort,
      "book/book.module.ts": `await import('@modules/user/database/user.repository.port.js')`,
      "user/user.entity.ts": "",
    };

    expect(problems(files)).toEqual([
      "book/book.module.ts imports user's repository port (database/user.repository.port): read through its Reads, write through its Writes",
      portProblem,
    ]);
    expect(
      problems(files, {
        allowed: { ports: { "* -> user": "its port is its whole interface" } },
      }),
    ).toEqual([]);
    expect(
      problems(files, { allowed: { ports: { "book -> user": "one seam" } } }),
    ).toEqual([portProblem]);
  });

  it("Should name another module's table, once per file, and who owns it", () => {
    const files = {
      "rental/database/realRental.repository.ts":
        "tx.bookItem.update(); tx.bookItem.create(); this.prisma.shelf.count();",
      "book/book.entity.ts": "",
    };
    const bookItem =
      "rental/database/realRental.repository.ts names book's table bookItem: go through its Reads or Writes";

    expect(problems(files)).toEqual([
      bookItem,
      bookItem.replace("bookItem", "shelf"),
    ]);
    expect(
      problems(files, {
        owners: { Shelf: "rental" },
        allowed: { tables: { "rental -> bookItem": "one write" } },
      }),
    ).toEqual([]);
    expect(problems(files, { owners: { "book.prisma": "rental" } })).toEqual(
      [],
    );
    expect(problems(files, { clients: ["client"] })).toEqual([]);
  });

  it("Should name each import cycle once, by its shortest way round", () => {
    const files = {
      "a/a.ts": imports("b/domain/b"),
      "a/other.ts": imports("b/domain/b"),
      "b/domain/b.ts": `${imports("c/domain/c")}\n${imports("d/domain/d")}`,
      "c/domain/c.ts": `${imports("a/a")}\n${imports("d/domain/d")}`,
      "d/domain/d.ts": "",
      "e/e.ts": `import "@modules/a/a";\n${imports("f/f")}`,
      "f/f.ts": imports("e/e"),
    };
    const abc =
      "Modules import each other: a -> b (a/a.ts), b -> c (b/domain/b.ts), c -> a (c/domain/c.ts)";

    expect(problems(files)).toEqual([
      abc,
      "Modules import each other: e -> f (e/e.ts), f -> e (f/f.ts)",
    ]);
    expect(
      problems(files, { allowed: { imports: { "f -> e": "a type" } } }),
    ).toEqual([abc]);
  });

  it("Should close no cycle with a seam's import nor a fake's", () => {
    expect(
      problems({
        "a/a.ts": imports("b/b"),
        "b/b.ts": `${imports("a/database/aReads")}${imports("a/database/aWrites")}${imports("a/database/a.ports")}`,
        "b/database/fakeB.repository.ts": imports("a/a"),
      }),
    ).toEqual([]);
  });

  it("Should name the exceptions nothing needs any more", () => {
    expect(
      problems(
        { "user/user.ts": "" },
        {
          owners: { Gone: "user" },
          allowed: {
            ports: { "book -> user": "why" },
            tables: { "book -> user": "why" },
            imports: { "book -> user": "why" },
          },
        },
      ),
    ).toEqual([
      '"book -> user" is in `allowed.ports`, but nothing needs it',
      '"book -> user" is in `allowed.tables`, but nothing needs it',
      '"book -> user" is in `allowed.imports`, but nothing needs it',
      '"Gone" is in `owners`, but nothing needs it',
    ]);
  });

  it("Should say when a folder holds no module or no model, as a wrong one does", () => {
    const found = problems({ "shared/a.ts": "" }, {}, {});

    expect(found.map((problem) => problem.replace(/^.*\//, ""))).toEqual([
      "modules holds no module",
      "schema holds no model",
    ]);
  });
});
