import { requestContext } from "@fastify/request-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { executeTask } from "../application/executeTask.js";
import { E, TE } from "../application/monads.js";
import { PrismaAuditLog } from "../prisma/prismaAuditLog.js";
import { spyLogger } from "../specHelpers.js";
import * as entry from "./index.js";
import {
  auditedRuns,
  currentRequesterId,
  identifyRequester,
  keepRequester,
  MemoryAuditLog,
  noteForAudit,
  type AuditFilter,
} from "./index.js";

const window = { page: 0, limit: 20, offset: 0 };

// What an app's entries may name besides the record
const Area = z.object({
  area: z.enum(["north", "south"]).nullable().catch(null),
});
type Area = z.output<typeof Area>;

/** A request's context in memory, as the plugin's outside its hook has
 * none. */
const inRequest = () => {
  const held = new Map<unknown, unknown>();
  vi.spyOn(requestContext, "set").mockImplementation((key, value) => {
    held.set(key, value);
  });
  vi.spyOn(requestContext, "get").mockImplementation(
    (key: unknown) => held.get(key) as never,
  );
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("The package's audit entry", () => {
  it("Should export what an app's audit takes", () => {
    expect(Object.keys(entry).sort()).toEqual([
      "AuditEntry",
      "AuditLog",
      "MemoryAuditLog",
      "auditEntryOf",
      "auditedRuns",
      "currentRequesterId",
      "identifyRequester",
      "keepRequester",
      "noteForAudit",
    ]);
  });
});

describe("The requester", () => {
  it("Should be the user the checks set, none without one, or who the run found", () => {
    expect(currentRequesterId()).toBeNull();
    inRequest();

    keepRequester({ sub: "u1" });
    expect(currentRequesterId()).toBe("u1");
    keepRequester(undefined);
    expect(currentRequesterId()).toBeNull();
    identifyRequester("u7");
    expect(currentRequesterId()).toBe("u7");
  });
});

describe("auditedRuns", () => {
  // Ends a run of SaveThing with what it logs and answers
  const run = async (
    log: MemoryAuditLog | MemoryAuditLog<Area>,
    {
      logged,
      result = E.right(undefined),
      name = "SaveThing",
      command = true,
      unaudited,
    }: {
      logged?: unknown;
      result?: E.Either<Error, unknown>;
      name?: string;
      command?: boolean;
      unaudited?: readonly string[];
    },
  ) => {
    const { root, logger } = spyLogger();
    const hook = auditedRuns(log as MemoryAuditLog, {
      ...(unaudited && { unaudited }),
    });
    const ended = hook({ name, command, logged, given: logged, logger });
    await ended?.({ result, published: [], changedNothing: false });
    return root;
  };

  it("Should record a command that succeeded, with what it named and logged", async () => {
    const log = new MemoryAuditLog();
    const logged = { id: "w1", props: { name: "Ana" } };

    await run(log, { logged });

    expect(log.entries).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        userId: null,
        useCase: "SaveThing",
        recordId: "w1",
        input: logged,
        recordedAt: log.now,
      },
    ]);
  });

  it("Should name who asked as the run ends, a login naming its account meanwhile", async () => {
    inRequest();
    const log = new MemoryAuditLog();
    const { logger } = spyLogger();
    const ended = auditedRuns(log)({
      name: "Login",
      command: true,
      logged: undefined,
      given: undefined,
      logger,
    });

    identifyRequester("u7");
    await ended?.({
      result: E.right(undefined),
      published: [],
      changedNothing: false,
    });

    expect(log.entries).toMatchObject([{ userId: "u7", input: null }]);
  });

  it("Should keep what the run noted beside the input, which may name the record", async () => {
    inRequest();
    const log = new MemoryAuditLog();
    noteForAudit({ replay: true });
    noteForAudit({ id: "s1" });

    await run(log, { logged: undefined });
    await run(log, { logged: { email: "a@b.c" } });
    await run(log, { logged: "u1" });

    const note = { id: "s1", replay: true };
    expect(log.entries).toMatchObject([
      { recordId: "s1", input: note },
      { recordId: "s1", input: { email: "a@b.c", ...note } },
      { recordId: "s1", input: { input: "u1", ...note } },
    ]);
  });

  it("Should take the record from a lone id, or from what was created", async () => {
    const log = new MemoryAuditLog();

    await run(log, { logged: "u1" });
    await run(log, { logged: { name: "Ana" }, result: E.right({ id: "u2" }) });
    await run(log, { logged: ["u3"], result: E.right(null) });

    expect(log.entries.map(({ recordId }) => recordId)).toEqual([
      "u1",
      "u2",
      null,
    ]);
  });

  it("Should keep the input as plain JSON, cut when too large or not JSON", async () => {
    const log = new MemoryAuditLog();

    await run(log, { logged: { at: new Date("2026-10-21T12:00:00Z") } });
    await run(log, { logged: { rows: "x".repeat(16_000) } });
    await run(log, { logged: { big: BigInt(1) } });

    expect(log.entries.map(({ input }) => input)).toEqual([
      { at: "2026-10-21T12:00:00.000Z" },
      { truncated: true, length: 16_011 },
      { truncated: true },
    ]);
  });

  it("Should keep what else the app's entries name, as none when the input doesn't", async () => {
    const log = new MemoryAuditLog<Area>(Area);

    await run(log, { logged: { area: "north" } });
    await run(log, { logged: { area: "nowhere" } });
    await run(log, { logged: "u1" });

    expect(log.entries.map(({ area }) => area)).toEqual(["north", null, null]);
  });

  it("Should record no query, refused command nor unaudited one", async () => {
    const log = new MemoryAuditLog();

    await run(log, { command: false });
    await run(log, { result: E.left(new Error("refused")) });
    await run(log, { name: "ReadNews", unaudited: ["ReadNews"] });

    expect(log.entries).toEqual([]);
  });

  it("Should answer though the entry couldn't be written, and log it", async () => {
    const log = new MemoryAuditLog();
    const down = new Error("down");
    log.record = () => TE.left(down);

    const root = await run(log, {});

    expect(root.error.mock.calls).toEqual([
      [{ err: down }, "SaveThing not audited"],
    ]);
  });
});

describe("The audit logs' pages", () => {
  const at = (hour: number) =>
    new Date(`2026-10-21T${String(hour).padStart(2, "0")}:00:00Z`);

  it("Should answer the entries that match, newest first, by page", async () => {
    const log = new MemoryAuditLog<Area>(Area);
    const entries = [
      { userId: "u1", useCase: "CreateWorker", recordId: "w1", area: "north" },
      { userId: "u2", useCase: "UpdateWorker", recordId: "w1", area: "south" },
      { userId: null, useCase: "Login", recordId: null, area: null },
    ] as const;
    for (const [hour, entry] of entries.entries()) {
      log.now = at(hour);
      await executeTask(log.record({ ...entry, input: null }));
    }
    const found = async (filter: AuditFilter<Area>) =>
      (await executeTask(log.findPage(filter, window))).data.map(
        ({ useCase }) => useCase,
      );

    expect(
      await Promise.all(
        [
          {},
          { userId: "", useCase: "", operation: "", area: undefined },
          { userId: "u1" },
          { recordId: "w1" },
          { operation: "Login" },
          { operation: "Log" },
          { useCase: "worker" },
          { useCase: "update", operation: "UpdateWorker" },
          { area: "north" as const },
          { from: at(1) },
          { from: at(0), before: at(1) },
        ].map(found),
      ),
    ).toEqual([
      ["Login", "UpdateWorker", "CreateWorker"],
      ["Login", "UpdateWorker", "CreateWorker"],
      ["CreateWorker"],
      ["UpdateWorker", "CreateWorker"],
      ["Login"],
      [],
      ["UpdateWorker", "CreateWorker"],
      ["UpdateWorker"],
      ["CreateWorker"],
      ["Login", "UpdateWorker"],
      ["CreateWorker"],
    ]);
    expect(
      await executeTask(log.findPage({}, { page: 1, limit: 2, offset: 2 })),
    ).toMatchObject({
      count: 3,
      page: 1,
      limit: 2,
      data: [{ useCase: "CreateWorker" }],
    });
  });
});

describe("PrismaAuditLog", () => {
  const row = {
    id: "0199f0b5-0f6e-4d0b-9d3b-3f2f8f1c2a11",
    userId: "u1",
    useCase: "SaveThing",
    recordId: null,
    input: null,
    recordedAt: new Date("2026-10-21T12:00:00Z"),
  };
  const model = {
    create: vi.fn((_: object) => Promise.resolve({})),
    findMany: vi.fn((_: object) => Promise.resolve<unknown[]>([])),
    count: vi.fn((_: object) => Promise.resolve(1)),
  };
  class AreaAuditLog extends PrismaAuditLog<Area> {
    constructor() {
      super(() => model, Area);
    }
  }
  class PlainAuditLog extends PrismaAuditLog {
    constructor() {
      super(() => model);
    }
  }
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Should store an entry with a new id, its input left out when none", async () => {
    const entry = { userId: "u1", useCase: "SaveThing", recordId: null };
    const log = new AreaAuditLog();

    await executeTask(log.record({ ...entry, area: "north", input: { a: 1 } }));
    await executeTask(log.record({ ...entry, area: null, input: null }));

    const id = expect.stringMatching(/^[0-9a-f-]{36}$/);
    expect(model.create.mock.calls).toEqual([
      [{ data: { ...entry, id, area: "north", input: { a: 1 } } }],
      [{ data: { ...entry, id, area: null } }],
    ]);
  });

  it("Should ask for what matches, newest first, by page", async () => {
    const from = new Date("2026-10-21T00:00:00Z");
    const before = new Date("2026-10-22T00:00:00Z");
    model.findMany.mockResolvedValue([{ ...row, area: "north" }]);

    const page = await executeTask(
      new AreaAuditLog().findPage(
        {
          userId: "u1",
          operation: "UpdateWorker",
          useCase: "work",
          recordId: "",
          area: "north",
          from,
          before,
        },
        { page: 2, limit: 5, offset: 10 },
      ),
    );

    const where = {
      userId: "u1",
      useCase: "UpdateWorker",
      area: "north",
      AND: { useCase: { contains: "work", mode: "insensitive" } },
      recordedAt: { gte: from, lt: before },
    };
    expect(model.findMany.mock.calls).toEqual([
      [
        {
          where,
          skip: 10,
          take: 5,
          orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
        },
      ],
    ]);
    expect(model.count.mock.calls).toEqual([[{ where }]]);
    expect(page).toEqual({
      count: 1,
      page: 2,
      limit: 5,
      data: [{ ...row, area: "north" }],
    });
  });

  it("Should take a period open at either end, and no filter at all", async () => {
    const log = new PlainAuditLog();
    const day = new Date("2026-10-21T00:00:00Z");

    await executeTask(log.findPage({ from: day }, window));
    await executeTask(log.findPage({ before: day }, window));
    await executeTask(log.findPage({}, window));

    expect(model.count.mock.calls).toEqual([
      [{ where: { recordedAt: { gte: day } } }],
      [{ where: { recordedAt: { lt: day } } }],
      [{ where: {} }],
    ]);
  });

  it("Should answer the rows checked", async () => {
    const log = new PlainAuditLog();
    model.findMany.mockResolvedValueOnce([row]);
    expect((await executeTask(log.findPage({}, window))).data).toEqual([row]);

    model.findMany.mockResolvedValueOnce([{ ...row, useCase: "" }]);
    expect(E.isLeft(await log.findPage({}, window)())).toBe(true);
  });
});
