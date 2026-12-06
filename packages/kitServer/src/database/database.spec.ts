import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { Container, injectable, type Token } from "../application/container.js";
import { executeTask } from "../application/executeTask.js";
import { E, FPF, O, Ord, S, TE } from "../application/monads.js";
import { validateFromUnknown } from "../application/validateWith.js";
import {
  DomainError,
  DomainErrorKindEnum,
  domainError,
} from "../domain/domain.errors.js";
import { FakeRows } from "./fakeRows.js";
import { portBindings, type PortBinding } from "./portBindings.js";
import { validateMaybeRow, validateRows } from "./rows.js";
import {
  afterWrite,
  clashOf,
  ensureFree,
  repeatedKey,
  scoped,
  uniqueKeys,
} from "./uniqueKeys.js";
import { UnknownException, unknownException } from "./unknownException.js";

const Row = z.object({ id: z.string(), name: z.string() });
type Row = z.infer<typeof Row>;
const validate = validateFromUnknown(Row, "Row");

describe("Rows", () => {
  it("Should validate every row, failing on the first that doesn't match", () => {
    expect(validateRows(validate)([{ id: "1", name: "a" }])).toEqual(
      E.right([{ id: "1", name: "a" }]),
    );
    expect(E.isLeft(validateRows(validate)([{ id: 1 }]))).toBe(true);
  });

  it("Should read a missing row as none", () => {
    expect(validateMaybeRow(validate)(null)).toEqual(E.right(O.none));
    expect(validateMaybeRow(validate)(undefined)).toEqual(E.right(O.none));
    expect(validateMaybeRow(validate)({ id: "1", name: "a" })).toEqual(
      E.right(O.some({ id: "1", name: "a" })),
    );
  });
});

// A port's methods, written with the helpers
class FakeRowRepository extends FakeRows<Row> {
  protected readonly validate = validate;

  findById = this.readById;
  findAll = (): TE.TaskEither<Error, Row[]> => this.read();
  findNamed = (name: string): TE.TaskEither<Error, Row[]> =>
    this.read((row) => row.name === name);
  findFirstNamed = (name: string): O.Option<Row> =>
    this.first((row) => row.name === name);
  save = this.saveRow;
  inOrder = this.pageOf(() => true);
  byName = this.pageOf(
    () => true,
    Ord.contramap((row: Row) => row.name)(S.Ord),
  );
}

describe("FakeRows", () => {
  const rowsOf = () => {
    const rows = new FakeRowRepository();
    rows.given({ id: "1", name: "b" }, { id: "2", name: "a" });
    return rows;
  };

  it("Should hold the given rows in insertion order, one per id", async () => {
    const rows = rowsOf();
    rows.given({ id: "1", name: "c" });
    await executeTask(rows.save({ id: "3", name: "a" }));

    expect(rows.held()).toEqual([
      { id: "1", name: "c" },
      { id: "2", name: "a" },
      { id: "3", name: "a" },
    ]);
  });

  it("Should read rows validated, by id or by what they match", async () => {
    const rows = rowsOf();

    expect(await executeTask(rows.findById("2"))).toEqual(
      O.some({ id: "2", name: "a" }),
    );
    expect(await executeTask(rows.findById("9"))).toEqual(O.none);
    expect(await executeTask(rows.findAll())).toHaveLength(2);
    expect(await executeTask(rows.findNamed("a"))).toEqual([
      { id: "2", name: "a" },
    ]);
    expect(rows.findFirstNamed("b")).toEqual(O.some({ id: "1", name: "b" }));
  });

  it("Should refuse a row its schema doesn't accept", async () => {
    const rows = rowsOf();
    // What the database could hold, but a read refuses
    rows.given(FPF.unsafeCoerce<unknown, Row>({ id: "4", name: 4 }));

    await expect(executeTask(rows.findAll())).rejects.toThrow();
  });

  it("Should page the rows in insertion order, or sorted by the order", async () => {
    const rows = rowsOf();

    expect(
      await executeTask(rows.inOrder({ page: 0, limit: 1, offset: 0 })),
    ).toEqual({ data: [{ id: "1", name: "b" }], count: 2, page: 0, limit: 1 });
    const page = await executeTask(
      rows.byName({ page: 0, limit: 10, offset: 0 }),
    );
    expect(page.data.map((row) => row.name)).toEqual(["a", "b"]);
  });
});

class CodeTaken extends domainError(
  DomainErrorKindEnum.Conflict,
  "test.codeTaken",
  "Código em uso.",
) {}
class NameTaken extends domainError(
  DomainErrorKindEnum.Conflict,
  "test.nameTaken",
  "Nome em uso.",
) {}

interface Keyed {
  id: string;
  section: string;
  name: string;
  code: string | null;
}

// A name per section, and a code among all when there is one
const keyedKeys = uniqueKeys<Keyed>()({
  name: {
    key: ({ section, name }) => scoped(section, name.toLowerCase()),
    error: () => new NameTaken(),
  },
  code: { key: ({ code }) => code, error: () => new CodeTaken() },
});

const keyed = (id: string, fields: Partial<Keyed> = {}): Keyed => ({
  id,
  section: "a",
  name: `Row ${id}`,
  code: null,
  ...fields,
});

describe("Unique keys", () => {
  const first = keyed("1", { name: "Tupia", code: "T1" });
  const rows = [first, keyed("2", { section: "b", name: "Serra" })];

  it("Should find the first key a row shares with another, and that row", () => {
    expect(clashOf(keyedKeys)(rows)(keyed("3", { name: "TUPIA" }))).toEqual(
      O.some({ key: "name", other: first }),
    );
    expect(clashOf(keyedKeys)(rows)(keyed("3", { code: "T1" }))).toEqual(
      O.some({ key: "code", other: first }),
    );
    // Only the keys asked for
    expect(
      clashOf(keyedKeys, ["code"])(rows)(keyed("3", { name: "Tupia" })),
    ).toEqual(O.none);
  });

  it("Should not clash a row with itself, another scope or an empty key", () => {
    expect(clashOf(keyedKeys)(rows)(first)).toEqual(O.none);
    expect(
      clashOf(keyedKeys)(rows)(keyed("3", { section: "b", name: "Tupia" })),
    ).toEqual(O.none);
    expect(
      clashOf(keyedKeys)([keyed("4")])(keyed("3", { name: "Row 5" })),
    ).toEqual(O.none);
  });

  it("Should check a request's fields before its row exists", () => {
    const names = uniqueKeys<{ name: string }>()({
      name: { key: ({ name }) => name, error: () => new NameTaken() },
    });
    expect(ensureFree(names, rows)({ name: "Serra" })).toEqual(
      E.left(expect.any(NameTaken)),
    );
    expect(ensureFree(names, rows)({ id: "2", name: "Serra" })).toEqual(
      E.right({ id: "2", name: "Serra" }),
    );
  });

  it("Should answer the first repeated key's error, as an index would", () => {
    expect(repeatedKey(keyedKeys)(rows)).toEqual(O.none);
    expect(
      repeatedKey(keyedKeys)([...rows, keyed("3", { code: "T1" })]),
    ).toEqual(O.some(expect.any(CodeTaken)));
    expect(
      repeatedKey(keyedKeys)([
        ...rows,
        keyed("3", { name: "tupia", code: "T1" }),
      ]),
    ).toEqual(O.some(expect.any(NameTaken)));
  });

  it("Should leave the rows as a write would", () => {
    const renamed = { ...first, name: "Plaina" };
    const added = keyed("3");
    expect(afterWrite(rows, [renamed, added])).toEqual([
      rows[1],
      renamed,
      added,
    ]);
  });
});

describe("unknownException", () => {
  it("Should be a 500 coded unknown, in both languages, keeping its cause", () => {
    const cause = new Error("connection lost");
    const error = unknownException(cause);

    expect(error).toBeInstanceOf(UnknownException);
    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({
      kind: DomainErrorKindEnum.Unknown,
      code: "unknown",
      message: "Algo deu errado. Tente novamente.",
      messages: {
        "pt-BR": "Algo deu errado. Tente novamente.",
        "en-US": "Something went wrong. Please try again.",
      },
      cause,
    });
  });
});

describe("portBindings", () => {
  // The app's database token, an extended client's class as much as a
  // generated one's
  class Database {
    readonly url = "postgres://test";
  }
  abstract class ItemReads {
    abstract names(): string[];
  }
  abstract class ItemsExported {
    abstract count(): number;
  }
  abstract class ItemRepository extends ItemReads {
    abstract count(): number;
  }
  class RealItems extends ItemRepository {
    constructor(readonly db: Database) {
      super();
    }
    names = () => [this.db.url];
    count = () => 1;
  }
  injectable(RealItems, [Database]);
  class FakeItems extends ItemRepository {
    names = () => ["fake"];
    count = () => 0;
  }

  const { portBinding, repositoryOf, readsOf, exportedOf } =
    portBindings(Database);

  it("Should bind the port to the real repository, and keep the binding as given", () => {
    const items = portBinding({
      port: ItemRepository,
      real: RealItems,
      fake: FakeItems,
    });
    expect(items).toEqual({
      port: ItemRepository,
      real: RealItems,
      fake: FakeItems,
    });
    expectTypeOf(items).toEqualTypeOf<PortBinding<ItemRepository, Database>>();

    const container = new Container([Database, repositoryOf(items)]);
    expect(container.get(ItemRepository).names()).toEqual(["postgres://test"]);
  });

  it("Should give one Reads provider per binding, over a repository of its own", () => {
    const items = portBinding({
      port: ItemRepository,
      real: RealItems,
      fake: FakeItems,
      reads: ItemReads,
    });
    expect(readsOf(items)).toBe(readsOf(items));

    const container = new Container([
      Database,
      repositoryOf(items),
      readsOf(items),
      readsOf(items),
    ]);
    expect(container.get(ItemReads).names()).toEqual(["postgres://test"]);
    expect(container.get(ItemReads)).not.toBe(container.get(ItemRepository));
  });

  it("Should export the port's own repository under the exported class", () => {
    const items = portBinding({
      port: ItemRepository,
      real: RealItems,
      fake: FakeItems,
      exported: ItemsExported,
    });
    const both = portBinding({
      port: ItemRepository,
      real: RealItems,
      fake: FakeItems,
      reads: ItemReads,
      exported: ItemsExported,
    });
    // Both kept typed, as the harnesses bind them
    const typed: { reads: Token<ItemReads>; exported: Token<ItemsExported> } =
      both;
    expect(typed).toBe(both);

    const container = new Container([
      Database,
      repositoryOf(items),
      exportedOf(items),
    ]);
    expect(container.get(ItemsExported)).toBe(container.get(ItemRepository));
  });

  it("Should refuse what doesn't fit the port or the database", () => {
    class Other {
      readonly other = true;
    }
    portBinding({
      port: ItemRepository,
      real: RealItems,
      fake: FakeItems,
      // @ts-expect-error: a Reads the port doesn't extend
      reads: Other,
    });
    class OnAnotherDatabase extends RealItems {
      constructor(readonly other: Other) {
        super(new Database());
      }
    }
    portBinding({
      port: ItemRepository,
      // @ts-expect-error: a repository built with another database
      real: OnAnotherDatabase,
      fake: FakeItems,
    });
  });
});
