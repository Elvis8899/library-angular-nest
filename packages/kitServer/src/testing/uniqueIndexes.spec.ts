import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { uniqueIndexProblems } from "./uniqueIndexes.js";

describe("uniqueIndexProblems", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
  });

  // An app's migrations, in order, and its repositories' source
  const app = (migrations: readonly string[], source = "") => {
    const dir = mkdtempSync(join(tmpdir(), "kit-indexes-"));
    dirs.push(dir);
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src", "real.repository.ts"), source);
    for (const [index, sql] of migrations.entries()) {
      const folder = join(dir, "migrations", `2026010${String(index)}_change`);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, "migration.sql"), sql);
    }
    return { migrations: join(dir, "migrations"), sources: join(dir, "src") };
  };
  const unmapped = (index: string) =>
    `${index} has no error: map it (indexesOf, mapUniqueViolations), or say in \`unbreakable\` why no write breaks it`;

  it("Should find none when each index is mapped, quoted or as a key, or can't be broken", () => {
    const dirs = app(
      [
        `CREATE TABLE "User" ("id" TEXT NOT NULL, CONSTRAINT "User_pkey" PRIMARY KEY ("id"));
         CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
         CREATE UNIQUE INDEX "User_cpf_key" ON "User"("cpf");
         CREATE UNIQUE INDEX "User_number_key" ON "User"("number");
         CREATE INDEX "User_name_idx" ON "User"("name");`,
      ],
      `indexesOf(userKeys, { email: "User_email_key" });
       mapUniqueViolations({ User_cpf_key: cpfTaken, User_pkey: idTaken });`,
    );

    expect(
      uniqueIndexProblems({
        ...dirs,
        unbreakable: { User_number_key: "counted in the write" },
      }),
    ).toEqual([]);
  });

  it("Should name an index without its error, one only a comment names included", () => {
    const dirs = app(
      [`CREATE UNIQUE INDEX "User_email_key" ON "User"("email");`],
      `// "User_email_key" is checked first\n/** "User_email_key" */\nexport {};`,
    );

    expect(uniqueIndexProblems(dirs)).toEqual([unmapped("User_email_key")]);
  });

  it("Should hold a partial index as any other, keeping the error of the full one it replaces under its name", () => {
    const migrations = [
      `CREATE UNIQUE INDEX "Item_code_key" ON "Item"("code");`,
      `DROP INDEX "Item_code_key";
       CREATE UNIQUE INDEX "Item_code_key" ON "Item"("code") WHERE (active);
       CREATE UNIQUE INDEX "Item_open_code_key" ON "Item"("code") WHERE ("closedAt" IS NULL);`,
    ];

    expect(
      uniqueIndexProblems(app(migrations, `map({ Item_code_key: taken })`)),
    ).toEqual([unmapped("Item_open_code_key")]);
  });

  it("Should follow what the migrations drop, rename and declare as constraints", () => {
    const dirs = app(
      [
        `CREATE TABLE "Gone" ("id" TEXT);
         CREATE UNIQUE INDEX "Gone_a_key" ON "public"."Gone"("a");
         CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "Book_old_key" ON "Book"("old");
         CREATE UNIQUE INDEX "Book_isbn_key" ON "Book"("isbn");
         ALTER TABLE ONLY "Book" ADD CONSTRAINT "Book_title_key" UNIQUE ("title"),
           ADD CONSTRAINT "Book_pkey" PRIMARY KEY ("id");
         CREATE TABLE loan (id text, constraint loan_book_key unique (book));
         -- CREATE UNIQUE INDEX "Book_planned_key" ON "Book"("planned");`,
        `DROP INDEX IF EXISTS "Book_old_key";
         DROP TABLE "Gone";
         ALTER INDEX "Book_isbn_key" RENAME TO "Book_code_key";
         ALTER TABLE "Book" RENAME CONSTRAINT "Book_pkey" TO "Book_id_pkey";`,
      ],
      `map({ Book_id_pkey: taken })`,
    );

    expect(uniqueIndexProblems(dirs)).toEqual(
      ["Book_code_key", "Book_title_key", "loan_book_key"].map(unmapped),
    );
  });

  it("Should name a mapped index the migrations don't leave, with its file", () => {
    const dirs = app(
      [`CREATE UNIQUE INDEX "User_email_key" ON "User"("email");`],
      `map({ User_email_key: a, User_emial_key: b, uq_user_cpf: c })`,
    );

    expect(uniqueIndexProblems(dirs)).toEqual([
      "User_emial_key, named in real.repository.ts, isn't a unique index the migrations leave",
    ]);
    // An app's own names
    expect(uniqueIndexProblems({ ...dirs, names: /^uq_/ })).toEqual([
      "uq_user_cpf, named in real.repository.ts, isn't a unique index the migrations leave",
    ]);
  });

  it("Should name an exception that's gone, or is mapped after all", () => {
    const dirs = app(
      [`CREATE UNIQUE INDEX "User_email_key" ON "User"("email");`],
      `map({ User_email_key: taken })`,
    );

    expect(
      uniqueIndexProblems({
        ...dirs,
        unbreakable: { User_email_key: "why", User_old_key: "why" },
      }),
    ).toEqual([
      "User_email_key is in `unbreakable`, but real.repository.ts maps it",
      "User_old_key, in `unbreakable`, isn't a unique index the migrations leave",
    ]);
  });

  it("Should say when the migrations hold no unique index, as a wrong folder does", () => {
    const dirs = app([`CREATE TABLE "User" ("id" TEXT);`]);

    expect(uniqueIndexProblems(dirs)).toEqual([
      `${dirs.migrations}: no migration creates a unique index`,
    ]);
  });
});
