import { describe, expect, it } from "vitest";
import { O } from "../application/monads.js";
import {
  rotatedSession,
  rotationUpdates,
  type RefreshSession,
  type SessionRotation,
} from "./refreshSessions.js";

describe("A refresh session's rotation", () => {
  const noon = new Date("2026-10-21T12:00:00Z");
  const tomorrow = new Date("2026-10-22T12:00:00Z");
  const session: RefreshSession = {
    id: "s1",
    userId: "u1",
    currentJti: "j1",
    expiresAt: noon,
  };
  const rotation = (
    jti: string,
    changes: Partial<SessionRotation> = {},
  ): SessionRotation => ({
    id: "s1",
    jti,
    newJti: "j9",
    expiresAt: tomorrow,
    now: noon,
    reusableSince: new Date("2026-10-21T11:59:00Z"),
    ...changes,
  });

  it("Should rotate from the current jti, keeping it as the previous one", () => {
    expect(rotatedSession(rotation("j1"))(session)).toEqual(
      O.some({
        session: {
          ...session,
          currentJti: "j9",
          previousJti: "j1",
          rotatedAt: noon,
          expiresAt: tomorrow,
        },
        outcome: "rotated",
      }),
    );
  });

  it("Should rotate from the previous jti only within its grace, keeping when it was replaced", () => {
    const rotated = {
      ...session,
      currentJti: "j2",
      previousJti: "j1",
      rotatedAt: noon,
    };

    expect(rotatedSession(rotation("j1"))(rotated)).toEqual(
      O.some({
        session: { ...rotated, currentJti: "j9", expiresAt: tomorrow },
        outcome: "replayed",
      }),
    );
    expect(
      rotatedSession(
        rotation("j1", { reusableSince: new Date("2026-10-21T12:00:01Z") }),
      )(rotated),
    ).toEqual(O.none);
  });

  it("Should refuse any other jti, another session, or a session never rotated", () => {
    expect([
      rotatedSession(rotation("j0"))(session),
      rotatedSession(rotation("j1", { id: "s2" }))(session),
      rotatedSession(rotation("j0"))({
        ...session,
        previousJti: null,
        rotatedAt: null,
      }),
    ]).toEqual([O.none, O.none, O.none]);
  });

  it("Should give a database the same rule as two conditional writes", () => {
    expect(rotationUpdates(rotation("j1"))).toEqual([
      {
        where: { id: "s1", currentJti: "j1" },
        data: {
          currentJti: "j9",
          previousJti: "j1",
          rotatedAt: noon,
          expiresAt: tomorrow,
        },
      },
      {
        where: {
          id: "s1",
          previousJti: "j1",
          rotatedAt: { gte: new Date("2026-10-21T11:59:00Z") },
        },
        data: { currentJti: "j9", expiresAt: tomorrow },
      },
    ]);
  });
});
