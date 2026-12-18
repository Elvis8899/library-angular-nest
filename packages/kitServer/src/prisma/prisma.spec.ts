import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { executeTask } from "../application/executeTask.js";
import { E, FPF, O, TE } from "../application/monads.js";
import { validateFromUnknown } from "../application/validateWith.js";
import { uniqueKeys } from "../database/uniqueKeys.js";
import {
  UnknownException,
  unknownException,
} from "../database/unknownException.js";
import { DomainErrorKindEnum, domainError } from "../domain/domain.errors.js";
import * as prisma from "./index.js";
import {
  ensureWritten,
  indexesOf,
  mapForeignKeyViolation,
  mapUniqueViolations,
  prismaTasks,
  rethrowConflicts,
  rowReads,
  rowsOf,
  transactionTask,
  violatedUniqueIndex,
  type TransactionOf,
} from "./index.js";

describe("The package's prisma entry", () => {
  it("Should export the Prisma helpers", () => {
    expect(Object.keys(prisma).sort()).toEqual(
      [
        "PrismaAuditLog",
        "PrismaRefreshSessions",
        "ensureWritten",
        "indexesOf",
        "mapForeignKeyViolation",
        "mapUniqueViolations",
        "prismaTasks",
        "rethrowConflicts",
        "rowReads",
        "rowsOf",
        "transactionTask",
        "violatedUniqueIndex",
      ].sort(),
    );
  });
});

// Stands in for a Prisma delegate: its methods read `this`, as Prisma's do
class FakeDelegate {
  rows = [{ id: "1" }];
  name = "user";

  findMany(args: { take: number }): Promise<{ id: string }[]> {
    return Promise.resolve(this.rows.slice(0, args.take));
  }

  count(): Promise<number> {
    return Promise.reject(new Error("connection lost"));
  }
}

describe("prismaTasks", () => {
  const delegate = new FakeDelegate();
  const tasks = prismaTasks(() => delegate);

  it("Should run a method on the delegate and return its result", async () => {
    expect(await tasks.findMany({ take: 1 })()).toEqual(E.right([{ id: "1" }]));
  });

  it("Should turn a rejection into a 500 keeping it as the cause", async () => {
    const result = await tasks.count()();

    expect(result).toEqual(E.left(expect.any(UnknownException)));
    expect(E.isLeft(result) && result.left.cause).toEqual(
      new Error("connection lost"),
    );
  });

  it("Should read the delegate only when a method is used", () => {
    const delegateGetter = vi.fn(() => delegate);

    const lazyTasks = prismaTasks(delegateGetter);
    expect(delegateGetter).not.toHaveBeenCalled();

    void lazyTasks.findMany({ take: 1 });
    expect(delegateGetter).toHaveBeenCalledTimes(1);
  });

  it.each([["then"], ["name"], ["missing"]])(
    "Should leave %s undefined, since it isn't a method",
    (key) => {
      // Keys the type doesn't declare, read anyway
      const untyped: Record<string, unknown> = FPF.unsafeCoerce(tasks);
      expect(untyped[key]).toBeUndefined();
    },
  );
});

const Row = z.object({ id: z.string() });

// Stands in for a Prisma delegate, recording the queries it gets
const delegateOf = (rows: unknown[]) => ({
  findUnique: vi.fn((_: object) => Promise.resolve(rows[0] ?? null)),
  findFirst: vi.fn((_: object) => Promise.resolve(rows[0] ?? null)),
  findMany: vi.fn(
    (_?: { where?: { active?: boolean; id?: unknown }; orderBy?: object }) =>
      Promise.resolve(rows),
  ),
  count: vi.fn((_: object) => Promise.resolve(rows.length)),
});

const page = { page: 0, limit: 10, offset: 20 };

describe("rowReads", () => {
  it("Should read by id, ids, all and page, with the include and order", async () => {
    const delegate = delegateOf([{ id: "1" }]);
    const reads = rowReads(() => delegate, validateFromUnknown(Row, "Row"), {
      include: { lines: true },
      orderBy: { name: "asc" },
    });

    expect(await executeTask(reads.findById("1"))).toEqual(O.some({ id: "1" }));
    expect(delegate.findUnique).toHaveBeenCalledWith({
      where: { id: "1" },
      include: { lines: true },
    });
    await executeTask(reads.findByIds(["1"]));
    expect(delegate.findMany).toHaveBeenLastCalledWith({
      where: { id: { in: ["1"] } },
      include: { lines: true },
      orderBy: { name: "asc" },
    });
    expect(await executeTask(reads.findAll())).toEqual([{ id: "1" }]);
    expect(await executeTask(reads.findPage(page, { active: true }))).toEqual({
      data: [{ id: "1" }],
      count: 1,
      page: 0,
      limit: 10,
    });
    expect(delegate.findMany).toHaveBeenLastCalledWith({
      where: { active: true },
      skip: 20,
      take: 10,
      include: { lines: true },
      orderBy: { name: "asc" },
    });
    expect(delegate.count).toHaveBeenCalledWith({ where: { active: true } });
  });

  it("Should filter with findWhere and findFirstWhere", async () => {
    const delegate = delegateOf([{ id: "1" }]);
    const reads = rowReads(() => delegate, validateFromUnknown(Row, "Row"), {
      orderBy: { name: "asc" },
    });

    expect(await executeTask(reads.findWhere({ active: true }))).toEqual([
      { id: "1" },
    ]);
    expect(delegate.findMany).toHaveBeenLastCalledWith({
      where: { active: true },
      orderBy: { name: "asc" },
    });
    expect(
      await executeTask(reads.findWhere({ active: true }, { id: "desc" })),
    ).toEqual([{ id: "1" }]);
    expect(delegate.findMany).toHaveBeenLastCalledWith({
      where: { active: true },
      orderBy: { id: "desc" },
    });
    expect(await executeTask(reads.findFirstWhere({ id: "1" }))).toEqual(
      O.some({ id: "1" }),
    );
  });

  it("Should leave out what isn't given, and refuse rows that don't match", async () => {
    const delegate = delegateOf([]);
    const reads = rowReads(() => delegate, validateFromUnknown(Row, "Row"));

    expect(await executeTask(reads.findById("1"))).toEqual(O.none);
    await executeTask(reads.findPage(page));
    expect(delegate.findMany).toHaveBeenLastCalledWith({
      where: {},
      skip: 20,
      take: 10,
    });

    const wrong = rowReads(
      () => delegateOf([{ id: 1 }]),
      validateFromUnknown(Row, "Row"),
    );
    await expect(executeTask(wrong.findAll())).rejects.toThrow();
  });
});

class RowChanged extends domainError(
  DomainErrorKindEnum.Conflict,
  "row.changed",
  "Alterado.",
) {}

// A transaction's client, and a client with Prisma's two $transaction
// overloads: a list of queries, or writes given the transaction's client
interface Tx {
  readonly inTransaction: true;
}
class Client {
  readonly executed: string[] = [];

  $transaction<P extends Promise<unknown>[]>(
    queries: [...P],
    options?: { timeout?: number },
  ): Promise<unknown[]>;
  $transaction<R>(
    write: (tx: Tx) => Promise<R>,
    options?: { timeout?: number },
  ): Promise<R>;
  $transaction(
    work: Promise<unknown>[] | ((tx: Tx) => Promise<unknown>),
  ): Promise<unknown> {
    return typeof work === "function"
      ? work({ inTransaction: true })
      : Promise.all(work);
  }

  $executeRawUnsafe(sql: string): Promise<number> {
    this.executed.push(sql);
    return Promise.resolve(0);
  }
}

describe("transactionTask", () => {
  const client = new Client();

  it("Should hand the writes the client's transaction and answer what they do", async () => {
    expectTypeOf<TransactionOf<Client>>().toEqualTypeOf<Tx>();

    expect(
      await executeTask(
        transactionTask(client, (tx) => Promise.resolve(tx.inTransaction)),
      ),
    ).toBe(true);
  });

  it("Should pass a domain error through, and make anything else a 500", async () => {
    const changed = new RowChanged();

    expect(
      await transactionTask(client, () => Promise.reject(changed))(),
    ).toEqual(E.left(changed));
    expect(
      await transactionTask(client, () => Promise.reject(new Error("boom")))(),
    ).toEqual(E.left(expect.any(UnknownException)));
  });

  it("Should stop a conditional write that matched nothing with its changed error", () => {
    expect(() => {
      ensureWritten({ count: 0 }, () => new RowChanged());
    }).toThrow(RowChanged);
    expect(() => {
      ensureWritten({ count: 1 }, () => new RowChanged());
    }).not.toThrow();
  });
});

// What the pg adapter reports for a write that broke a unique constraint,
// and for one whose foreign key points to a missing row, as Prisma's
// PrismaClientKnownRequestError carries them
const prismaError = (code: string, meta?: object) =>
  Object.assign(new Error("Constraint failed"), {
    code,
    clientVersion: "7.10.1",
    meta,
  });
const uniqueViolation = (index: string) =>
  prismaError("P2002", {
    modelName: "User",
    driverAdapterError: {
      cause: { kind: "UniqueConstraintViolation", constraint: { index } },
    },
  });
const foreignKeyViolation = () => prismaError("P2003");

class EmailTaken extends domainError(
  DomainErrorKindEnum.Conflict,
  "user.emailTaken",
  "Email em uso.",
) {}

describe("Violations", () => {
  const emailTaken = new Error("email taken");
  const mapUserViolations = mapUniqueViolations({
    User_email_key: () => emailTaken,
  });

  it("Should read the broken index from a failed write", () => {
    expect(
      violatedUniqueIndex(unknownException(uniqueViolation("User_email_key"))),
    ).toEqual(O.some("User_email_key"));
    expect(violatedUniqueIndex(unknownException(new Error("boom")))).toEqual(
      O.none,
    );
  });

  it("Should replace a mapped violation with its domain error, and keep the rest", () => {
    const otherIndex = unknownException(uniqueViolation("User_other_key"));
    const otherError = unknownException(new Error("boom"));

    expect(
      mapUserViolations(unknownException(uniqueViolation("User_email_key"))),
    ).toBe(emailTaken);
    expect(mapUserViolations(otherIndex)).toBe(otherIndex);
    expect(mapUserViolations(otherError)).toBe(otherError);
  });

  it("Should map each key's index to its error", () => {
    const userKeys = uniqueKeys<{ email: string; cpf: string | null }>()({
      email: { key: ({ email }) => email, error: () => new EmailTaken() },
      cpf: { key: ({ cpf }) => cpf, error: () => new EmailTaken() },
    });
    const conflicts = indexesOf(userKeys, {
      email: "User_email_key",
      cpf: "User_cpf_key",
    });

    expect(Object.keys(conflicts)).toEqual(["User_email_key", "User_cpf_key"]);
    expect(conflicts.User_email_key?.()).toBeInstanceOf(EmailTaken);
  });

  it("Should replace a broken foreign key with its domain error, and keep other errors", () => {
    const missing = new Error("class not found");
    const mapMissing = mapForeignKeyViolation(() => missing);
    const otherError = unknownException(uniqueViolation("User_email_key"));

    expect(mapMissing(unknownException(foreignKeyViolation()))).toBe(missing);
    expect(mapMissing(otherError)).toBe(otherError);
  });

  it("Should rethrow a transaction's violation as its domain error, anything else as it was", async () => {
    const missing = new Error("user gone");
    const rethrow = rethrowConflicts(
      FPF.flow(
        mapUserViolations,
        mapForeignKeyViolation(() => missing),
      ),
    );
    const write = (error: Error) => Promise.reject(error).catch(rethrow);
    const boom = new Error("boom");

    await expect(write(uniqueViolation("User_email_key"))).rejects.toBe(
      emailTaken,
    );
    await expect(write(foreignKeyViolation())).rejects.toBe(missing);
    await expect(write(boom)).rejects.toBe(boom);
  });

  it("Should end a transaction with the rethrown domain error", async () => {
    const taken = new EmailTaken();
    const rethrow = rethrowConflicts(
      mapUniqueViolations({ User_email_key: () => taken }),
    );

    expect(
      await transactionTask(new Client(), () =>
        Promise.reject(uniqueViolation("User_email_key")).catch(rethrow),
      )(),
    ).toEqual(E.left(taken));
  });
});

// TE is the helpers' answer
expectTypeOf(
  transactionTask(new Client(), () => Promise.resolve(1)),
).toEqualTypeOf<TE.TaskEither<Error, number>>();

describe("rowsOf", () => {
  const Total = z.object({ total: z.string().transform(Number) });

  it("Should answer a raw query's rows, each read by its schema", async () => {
    const rows = await rowsOf(
      Total,
      "Total",
    )(() => Promise.resolve([{ total: "3", more: 1 }]))();

    expect(rows).toEqual(E.right([{ total: 3 }]));
  });

  it("Should fail on a row that doesn't match, or on the query", async () => {
    const down = new Error("down");

    expect(
      E.isLeft(
        await rowsOf(Total, "Total")(() => Promise.resolve([{ total: 3 }]))(),
      ),
    ).toBe(true);
    expect(
      await rowsOf(Total, "Total")(() => Promise.reject(down))(),
    ).toMatchObject(E.left({ cause: down }));
  });
});
