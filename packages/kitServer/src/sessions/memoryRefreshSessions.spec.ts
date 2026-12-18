import { describe, expect, it } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { O } from "../application/monads.js";
import { MemoryRefreshSessions } from "./memoryRefreshSessions.js";

describe("MemoryRefreshSessions", () => {
  const noon = new Date("2026-10-21T12:00:00Z");
  const session = (id: string, userId = "u1", expiresAt = noon) => ({
    id,
    userId,
    currentJti: `${id}-j1`,
    expiresAt,
  });
  const rotate = (store: MemoryRefreshSessions, id: string, jti: string) =>
    executeTask(
      store.rotate({
        id,
        jti,
        newJti: `${id}-j2`,
        expiresAt: noon,
        now: noon,
        reusableSince: noon,
      }),
    );

  it("Should keep a session, refusing a second with its id", async () => {
    const store = new MemoryRefreshSessions();
    await executeTask(store.create(session("s1")));

    await expect(executeTask(store.create(session("s1")))).rejects.toThrow(
      "Refresh session s1 exists",
    );
    expect(store.find("s1")).toEqual(O.some(session("s1")));
  });

  it("Should rotate by the rotation's rule", async () => {
    const store = new MemoryRefreshSessions();
    await executeTask(store.create(session("s1")));

    expect([
      await rotate(store, "s1", "s1-j1"),
      await rotate(store, "s1", "s1-j1"),
      await rotate(store, "s1", "s1-j0"),
      await rotate(store, "s9", "s9-j1"),
    ]).toEqual(["rotated", "replayed", "refused", "refused"]);
    expect(store.find("s1")).toEqual(
      O.some(
        expect.objectContaining({ currentJti: "s1-j2", previousJti: "s1-j1" }),
      ),
    );
  });

  it("Should delete a session, and the user's expired ones", async () => {
    const store = new MemoryRefreshSessions();
    const later = new Date("2026-10-21T12:00:01Z");
    await executeTask(store.create(session("s1")));
    await executeTask(store.create(session("s2", "u1", later)));
    await executeTask(store.create(session("s3", "u2")));
    await executeTask(store.create(session("s4")));

    await executeTask(store.deleteById("s4"));
    await executeTask(store.deleteById("s4"));
    await executeTask(store.deleteExpired("u1", later));

    expect(store.held().map(({ id }) => id)).toEqual(["s2", "s3"]);
  });
});
