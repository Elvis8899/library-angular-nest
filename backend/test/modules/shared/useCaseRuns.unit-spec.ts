import {
  Command,
  DomainEventPublisher,
  FPF,
  Logger,
  Query,
  RTE,
  RunHook,
  TE,
  UseCase,
} from "@elvis8899/kit-server";
import { requestContext } from "@fastify/request-context";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { AUDIT_INPUT_MAX, auditEntryOf } from "@shared/audit/auditEntry";
import { AuditLog } from "@shared/audit/auditLog";
import { auditedRuns } from "@shared/audit/auditedRuns";
import { FakeAuditLog } from "@shared/audit/fakeAuditLog";
import { keepRequester } from "@shared/audit/requester";
import {
  changedRTE,
  Resource,
  resourceChanged,
} from "@shared/domainEventPublisher/resourceChanged.event";
import { Metrics, timedRuns } from "@shared/metrics/metrics";
import { useCaseRuns } from "@test/util/metrics";
import { z } from "zod";

// The app's own hooks of every run (useCaseRunProviders): the audit and the
// timing; the kit's are its own package's specs

const fakeLogger = {
  withContext: vi.fn((): unknown => fakeLogger),
  info: vi.fn(),
  debug: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};
const logger = FPF.unsafeCoerce<typeof fakeLogger, Logger>(fakeLogger);
const publishEvent = vi.fn(() => TE.right(undefined));
const events = FPF.unsafeCoerce<object, DomainEventPublisher>({
  publishEvent,
});

const conflict = () => new Error("conflict");

beforeEach(() => {
  vi.clearAllMocks();
});

const auditLog = new FakeAuditLog();
const metrics = new Metrics();

// What UseCase knows of these is their class; it never runs their pipelines
class RenameThing extends Command(z.void()) {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

class SaveThing extends Command(z.void()) {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

class ThingsQuery extends Query()<undefined> {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

const hooksOf = (log: AuditLog): RunHook[] => [
  auditedRuns(log),
  timedRuns(metrics),
];

const useCaseFor = (handler: object, log: AuditLog = auditLog) =>
  new UseCase(logger, events, hooksOf(log), handler);

describe("[Unit] The runs' timing", () => {
  it("Should time each run with its outcome: ok, the domain error's kind or error", async () => {
    const before = await useCaseRuns(metrics, "RenameThing");

    const renaming = useCaseFor(new RenameThing());

    await renaming.run({}, RTE.right(1));
    await expect(
      renaming.run({}, RTE.left(userNotFoundException())),
    ).rejects.toThrow();
    await expect(renaming.run({}, RTE.left(conflict()))).rejects.toThrow();

    expect(before).toEqual({});
    expect(await useCaseRuns(metrics, "RenameThing")).toEqual({
      ok: 1,
      notFound: 1,
      error: 1,
    });
  });
});

describe("[Unit] The runs' audit", () => {
  const command = useCaseFor(new SaveThing());
  const query = useCaseFor(new ThingsQuery());

  beforeEach(() => {
    auditLog.entries.length = 0;
  });

  it("Should record a command that succeeded, with what it named", async () => {
    const input = { section: "pallet", id: "w1", props: { name: "Ana" } };

    await command.run(input, RTE.right(undefined));

    expect(auditLog.entries).toHaveLength(1);
    expect(auditLog.entries[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(auditLog.entries).toMatchObject([
      {
        userId: null,
        useCase: "SaveThing",
        recordId: "w1",
        input,
        recordedAt: auditLog.now,
      },
    ]);
  });

  it("Should name who sent the request, as its checks kept it", async () => {
    const requester = vi.spyOn(requestContext, "get").mockReturnValue("u7");

    await command.run({}, RTE.right(undefined));

    expect(auditLog.entries).toMatchObject([{ userId: "u7" }]);
    requester.mockRestore();
  });

  it("Should not record a query or a refused command", async () => {
    await query.run({ id: "w1" }, RTE.right([]));
    await expect(command.run({}, RTE.left(conflict()))).rejects.toThrow(
      "conflict",
    );

    expect(auditLog.entries).toEqual([]);
  });

  it("Should answer though the entry couldn't be written, and log it", async () => {
    const failing = useCaseFor(
      new SaveThing(),
      FPF.unsafeCoerce<object, AuditLog>({
        record: () => TE.left(new Error("down")),
      }),
    );

    await expect(failing.run({}, RTE.right(1))).resolves.toBe(1);
    expect(fakeLogger.error).toHaveBeenCalledWith(
      { err: new Error("down") },
      "SaveThing not audited",
    );
  });
});

describe("[Unit] keepRequester", () => {
  it("Should keep the user's id, or none without one", () => {
    const set = vi.spyOn(requestContext, "set").mockReturnValue(undefined);

    keepRequester({ sub: "u1" });
    keepRequester(undefined);

    expect(set.mock.calls).toEqual([
      ["requesterId", "u1"],
      ["requesterId", null],
    ]);
    set.mockRestore();
  });
});

describe("[Unit] auditEntryOf", () => {
  it("Should take the record from a lone id, or from what was created", () => {
    expect(auditEntryOf("DeleteUser", "u1", undefined, "u9")).toEqual({
      userId: "u9",
      useCase: "DeleteUser",
      recordId: "u1",
      input: "u1",
    });
    expect(
      auditEntryOf("CreateUser", { name: "Ana" }, { id: "u2" }, null),
    ).toMatchObject({ recordId: "u2" });
    expect(auditEntryOf("Refresh", undefined, null, null)).toMatchObject({
      recordId: null,
      input: null,
    });
  });

  it("Should keep the input as plain JSON, cut when too large or not JSON", () => {
    const at = new Date("2026-10-21T12:00:00Z");

    expect(auditEntryOf("X", { at }, 1, null).input).toEqual({
      at: "2026-10-21T12:00:00.000Z",
    });
    expect(
      auditEntryOf("X", { rows: "x".repeat(AUDIT_INPUT_MAX) }, 1, null).input,
    ).toEqual({ truncated: true, length: AUDIT_INPUT_MAX + 11 });
    expect(auditEntryOf("X", { big: BigInt(1) }, 1, null).input).toEqual({
      truncated: true,
    });
  });
});

describe("[Unit] changedRTE", () => {
  it("Should tell the screens each change, in order", async () => {
    await useCaseFor(new SaveThing()).run(
      {},
      changedRTE(
        { resource: Resource.Users, key: "u1" },
        { resource: Resource.Books },
      ),
    );

    expect(publishEvent.mock.calls).toEqual([
      [resourceChanged({ resource: Resource.Users, key: "u1" })],
      [resourceChanged({ resource: Resource.Books })],
    ]);
  });
});
