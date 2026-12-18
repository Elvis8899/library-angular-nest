import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { PrismaRefreshSessions } from "./prismaRefreshSessions.js";

describe("PrismaRefreshSessions", () => {
  const rows = {
    create: vi.fn((_: object) => Promise.resolve({})),
    updateMany: vi.fn((_: object) => Promise.resolve({ count: 1 })),
    deleteMany: vi.fn((_: object) => Promise.resolve({ count: 0 })),
  };
  class Sessions extends PrismaRefreshSessions {
    constructor() {
      super(() => rows);
    }
  }
  const store = new Sessions();
  const noon = new Date("2026-10-21T12:00:00Z");
  const tomorrow = new Date("2026-10-22T12:00:00Z");
  const since = new Date("2026-10-21T11:59:00Z");
  const rotate = () =>
    executeTask(
      store.rotate({
        id: "s1",
        jti: "j1",
        newJti: "j2",
        expiresAt: tomorrow,
        now: noon,
        reusableSince: since,
      }),
    );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Should write a session and delete them, by id or a user's expired", async () => {
    const session = {
      id: "s1",
      userId: "u1",
      currentJti: "j1",
      expiresAt: noon,
    };
    await executeTask(store.create(session));
    await executeTask(store.deleteById("s1"));
    await executeTask(store.deleteExpired("u1", noon));

    expect(rows.create.mock.calls).toEqual([[{ data: session }]]);
    expect(rows.deleteMany.mock.calls).toEqual([
      [{ where: { id: "s1" } }],
      [{ where: { userId: "u1", expiresAt: { lt: noon } } }],
    ]);
  });

  it("Should rotate from the current token in one write", async () => {
    expect(await rotate()).toBe("rotated");
    expect(rows.updateMany.mock.calls).toEqual([
      [
        {
          where: { id: "s1", currentJti: "j1" },
          data: {
            currentJti: "j2",
            previousJti: "j1",
            rotatedAt: noon,
            expiresAt: tomorrow,
          },
        },
      ],
    ]);
  });

  it.each([
    ["a replay of the one just replaced", 1, "replayed"],
    ["a refusal, when that writes nothing either", 0, "refused"],
  ])("Should then try the previous token: %s", async (_, count, outcome) => {
    rows.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count });

    expect(await rotate()).toBe(outcome);
    expect(rows.updateMany.mock.lastCall).toEqual([
      {
        where: { id: "s1", previousJti: "j1", rotatedAt: { gte: since } },
        data: { currentJti: "j2", expiresAt: tomorrow },
      },
    ]);
  });
});
