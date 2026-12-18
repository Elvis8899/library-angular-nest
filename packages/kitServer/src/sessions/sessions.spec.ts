import jsonwebtoken from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { FPF, O, TE } from "../application/monads.js";
import { HttpError } from "../http/httpError.js";
import {
  AccessChanged,
  SessionEnded,
  sessionAccount,
  sessionSettings,
  sessionsContainer,
  spyLogger,
} from "../specHelpers.js";
import { AccessVersions } from "./accessVersions.js";
import { JwtService } from "./jwtService.js";
import {
  Sessions,
  refreshGraceMs,
  type RefreshedAccounts,
  type SessionAccount,
} from "./sessions.js";

describe("Sessions", () => {
  let ctx: ReturnType<typeof sessionsContainer>;
  let sessions: Sessions;
  beforeEach(() => {
    ctx = sessionsContainer();
    sessions = ctx.container.get(Sessions);
    ctx.versions.versions.set("user-1", 0);
  });

  const claimsOf = (token: string, secret = sessionSettings.refreshSecret) =>
    FPF.unsafeCoerce<unknown, Record<string, unknown>>(
      jsonwebtoken.verify(token, secret),
    );
  // A refresh of the account, as the app finds it
  const refreshing = (
    refreshToken: string,
    accounts: Partial<RefreshedAccounts<SessionAccount>> = {},
    { logger } = spyLogger(),
  ) =>
    executeTask(
      sessions.refresh(refreshToken, {
        find: () => TE.right(O.some(sessionAccount())),
        mayRefresh: () => true,
        account: (account) => account,
        ...accounts,
      })({ logger }),
    );
  // Its tokens, the account as it is now
  const refresh = async (refreshToken: string, account = sessionAccount()) =>
    (
      await refreshing(refreshToken, {
        find: () => TE.right(O.some(account)),
      })
    ).tokens;

  describe("start", () => {
    it("Should start a session, removing the account's expired ones, and sign its tokens", async () => {
      const old = await executeTask(sessions.start(sessionAccount()));
      ctx.clock.pass(86400 + 1);

      const tokens = await executeTask(
        sessions.start(sessionAccount({ accessVersion: 2, tokenVersion: 3 })),
      );

      const access = claimsOf(tokens.accessToken, sessionSettings.secret);
      const refreshClaims = claimsOf(tokens.refreshToken);
      expect(access).toMatchObject({
        sub: "user-1",
        email: "ana@example.com",
        av: 2,
        aud: "library",
        iss: "kit",
      });
      expect(access).not.toHaveProperty("ver");
      expect(refreshClaims).toMatchObject({ sub: "user-1", av: 2, ver: 3 });
      // Both name the session, which an ended may spare
      expect(access.sid).toBe(refreshClaims.sid);
      expect(Number(access.exp) - Number(access.iat)).toBe(3600);
      expect(Number(refreshClaims.exp) - Number(refreshClaims.iat)).toBe(86400);
      expect(ctx.store.find(String(refreshClaims.sid))).toEqual(
        O.some({
          id: refreshClaims.sid,
          userId: "user-1",
          currentJti: refreshClaims.jti,
          expiresAt: new Date("2026-10-23T12:00:01Z"),
        }),
      );
      expect(ctx.store.find(String(claimsOf(old.refreshToken).sid))).toEqual(
        O.none,
      );
    });

    it("Should fail with the store's error", async () => {
      const failure = new Error("database down");
      vi.spyOn(ctx.store, "create").mockReturnValue(TE.left(failure));

      await expect(executeTask(sessions.start(sessionAccount()))).rejects.toBe(
        failure,
      );
    });

    it("Should fail when it can't sign", async () => {
      const { container } = sessionsContainer({
        settings: {
          ...sessionSettings,
          refreshTokenTtl: FPF.unsafeCoerce("soon"),
        },
      });

      await expect(
        executeTask(container.get(Sessions).start(sessionAccount())),
      ).rejects.toBeInstanceOf(Error);
    });
  });

  describe("refresh", () => {
    it("Should rotate the session and sign the account's tokens as it is now", async () => {
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      ctx.clock.pass(60);

      const next = await refresh(
        refreshToken,
        sessionAccount({ accessVersion: 1, claims: { email: "new@x.com" } }),
      );

      const claims = claimsOf(next.refreshToken);
      expect(claims).toMatchObject({ sid: claimsOf(refreshToken).sid, av: 1 });
      expect(claimsOf(next.accessToken, sessionSettings.secret)).toMatchObject({
        email: "new@x.com",
        av: 1,
      });
      expect(ctx.store.find(String(claims.sid))).toEqual(
        O.some(
          expect.objectContaining({
            currentJti: claims.jti,
            previousJti: claimsOf(refreshToken).jti,
            rotatedAt: new Date("2026-10-21T12:01:00Z"),
            expiresAt: new Date("2026-10-22T12:01:00Z"),
          }),
        ),
      );
    });

    it("Should take the token just replaced again within the grace, and end the session after it", async () => {
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      await refresh(refreshToken);

      // Its answer lost: the same token again within the minute
      ctx.clock.pass(refreshGraceMs / 1000);
      const { tokens: retried, sid, replayed } = await refreshing(refreshToken);
      expect({ sid, replayed }).toEqual({
        sid: claimsOf(refreshToken).sid,
        replayed: true,
      });
      expect(claimsOf(retried.refreshToken).sid).toBe(sid);

      // A second later the minute since its replacement is past
      ctx.clock.pass(1);
      await expect(refresh(refreshToken)).rejects.toBeInstanceOf(SessionEnded);
      await expect(refresh(retried.refreshToken)).rejects.toBeInstanceOf(
        SessionEnded,
      );
      expect(ctx.store.find(String(claimsOf(refreshToken).sid))).toEqual(
        O.none,
      );
    });

    it("Should take the grace the settings give", async () => {
      ctx = sessionsContainer({
        settings: { ...sessionSettings, refreshGraceMs: 0 },
      });
      sessions = ctx.container.get(Sessions);
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      await refresh(refreshToken);
      ctx.clock.pass(1);

      await expect(refresh(refreshToken)).rejects.toBeInstanceOf(SessionEnded);
    });

    it("Should end the session when an older token is used again", async () => {
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      const second = await refresh(refreshToken);
      const third = await refresh(second.refreshToken);

      await expect(refresh(refreshToken)).rejects.toBeInstanceOf(SessionEnded);
      await expect(refresh(third.refreshToken)).rejects.toBeInstanceOf(
        SessionEnded,
      );
    });

    it.each([
      ["whose sessions ended since", sessionAccount({ tokenVersion: 1 })],
      ["of another account", sessionAccount({ id: "user-2" })],
    ])("Should refuse a token %s, keeping its session", async (_, account) => {
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );

      await expect(refresh(refreshToken, account)).rejects.toBeInstanceOf(
        SessionEnded,
      );
      expect(O.isSome(ctx.store.find(String(claimsOf(refreshToken).sid)))).toBe(
        true,
      );
    });

    it("Should answer the account it found for the token's, its session, and no replay", async () => {
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      const user = { key: "user-1", role: "reader" };
      const find = vi.fn((_: string) => TE.right(O.some(user)));

      const refreshed = await executeTask(
        sessions.refresh(refreshToken, {
          find,
          mayRefresh: ({ role }) => role === "reader",
          account: ({ key, role }) =>
            sessionAccount({ id: key, claims: { email: role } }),
        })(spyLogger()),
      );

      expect(find.mock.calls).toEqual([["user-1"]]);
      expect(refreshed).toEqual({
        user,
        sid: claimsOf(refreshToken).sid,
        replayed: false,
        tokens: {
          accessToken: expect.any(String),
          refreshToken: expect.any(String),
        },
      });
      expect(claimsOf(refreshed.tokens.refreshToken).email).toBe("reader");
    });

    it("Should refuse an account that's gone or may not refresh, keeping its session, and log why", async () => {
      const { refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      const failure = new Error("database down");
      const log = spyLogger();

      await expect(
        refreshing(refreshToken, { find: () => TE.right(O.none) }, log),
      ).rejects.toBeInstanceOf(SessionEnded);
      await expect(
        refreshing(refreshToken, { mayRefresh: () => false }),
      ).rejects.toBeInstanceOf(SessionEnded);
      await expect(
        refreshing(refreshToken, { find: () => TE.left(failure) }),
      ).rejects.toBe(failure);

      expect(log.root.warn).toHaveBeenCalledWith(
        "Error - Sessions.refresh failed",
      );
      expect(O.isSome(ctx.store.find(String(claimsOf(refreshToken).sid)))).toBe(
        true,
      );
    });

    it("Should refuse a token that isn't a refresh token", async () => {
      const { accessToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      const withoutSession = await ctx.container
        .get(JwtService)
        .signAsync(
          { sub: "user-1", ver: 0 },
          { secret: sessionSettings.refreshSecret },
        );

      for (const token of [accessToken, withoutSession, "not-a-jwt"])
        await expect(refreshing(token)).rejects.toBeInstanceOf(SessionEnded);
    });
  });

  describe("end", () => {
    // What a request's check says of each token
    const statuses = async (...tokens: readonly { accessToken: string }[]) =>
      Promise.all(
        tokens.map(
          async ({ accessToken }) =>
            (await sessions.verifyAccess(accessToken)).status,
        ),
      );
    const sidOf = (token: string) => String(claimsOf(token).sid);

    it("Should end one session, its tokens refused at once and its login's others going on", async () => {
      const phone = await executeTask(sessions.start(sessionAccount()));
      const desk = await executeTask(sessions.start(sessionAccount()));
      const later = await refresh(phone.refreshToken);
      const heard = vi.fn();
      ctx.container.get(AccessVersions).watch(heard);

      const sid = sidOf(phone.refreshToken);
      await executeTask(sessions.end({ sub: "user-1", sid }));

      expect(await statuses(phone, later, desk)).toEqual([
        "outdated",
        "outdated",
        "current",
      ]);
      await expect(refresh(later.refreshToken)).rejects.toBeInstanceOf(
        SessionEnded,
      );
      expect((await refresh(desk.refreshToken)).accessToken).toBeTruthy();
      expect(heard.mock.calls).toEqual([
        [{ userIds: ["user-1"], reason: "ended", only: { sid } }],
      ]);
    });

    it("Should keep it in mind until its access tokens expired", async () => {
      const first = await executeTask(sessions.start(sessionAccount()));
      const second = await executeTask(sessions.start(sessionAccount()));
      const end = ({ refreshToken }: typeof first) =>
        executeTask(sessions.end({ sub: "user-1", sid: sidOf(refreshToken) }));
      await end(first);
      ctx.clock.pass(sessionSettings.accessTokenTtl);
      await end(second);
      expect(await statuses(first, second)).toEqual(["outdated", "outdated"]);

      // Past it only the token's own expiry, the real clock's, is left
      ctx.clock.pass(61);
      await end(second);
      expect(await statuses(first, second)).toEqual(["current", "outdated"]);
    });

    it("Should end nothing for a token without a session, nor when the store fails", async () => {
      const tokens = await executeTask(sessions.start(sessionAccount()));
      await executeTask(sessions.end({ sub: "user-1" }));
      const failure = new Error("database down");
      vi.spyOn(ctx.store, "deleteById").mockReturnValue(TE.left(failure));

      await expect(
        executeTask(
          sessions.end({ sub: "user-1", sid: sidOf(tokens.refreshToken) }),
        ),
      ).rejects.toBe(failure);
      expect(await statuses(tokens)).toEqual(["current"]);
    });
  });

  describe("verifyAccess", () => {
    it("Should tell a current token, an outdated one and one that isn't ours", async () => {
      const { accessToken, refreshToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      const before = await sessions.verifyAccess<{ email: string }>(
        accessToken,
      );
      ctx.versions.versions.set("user-1", 1);
      await executeTask(ctx.container.get(AccessVersions).changed(["user-1"]));

      expect(before).toEqual({
        status: "current",
        claims: expect.objectContaining({
          sub: "user-1",
          email: "ana@example.com",
        }),
      });
      expect(await sessions.verifyAccess(accessToken)).toEqual({
        status: "outdated",
        claims: expect.objectContaining({ sub: "user-1", av: 0 }),
      });
      expect(await sessions.verifyAccess(refreshToken)).toEqual({
        status: "invalid",
      });
    });

    it("Should count a token without a version as version 0", async () => {
      const token = await ctx.container
        .get(JwtService)
        .signAsync({ sub: "user-1" });

      expect(await sessions.verifyAccess(token)).toMatchObject({
        status: "current",
      });
    });

    it("Should fail when the versions can't be read", async () => {
      const failure = new Error("database down");
      vi.spyOn(ctx.versions, "versionsOf").mockReturnValue(TE.left(failure));
      const { accessToken } = await executeTask(
        sessions.start(sessionAccount()),
      );

      await expect(sessions.verifyAccess(accessToken)).rejects.toBe(failure);
    });
  });

  describe("handshake", () => {
    it("Should answer a current token's claims", async () => {
      const { accessToken } = await executeTask(
        sessions.start(sessionAccount()),
      );

      await expect(
        sessions.handshake<{ email: string }>({ token: accessToken }),
      ).resolves.toMatchObject({ sub: "user-1", email: "ana@example.com" });
    });

    it("Should refuse an outdated token, or one whose version can't be read", async () => {
      const { accessToken } = await executeTask(
        sessions.start(sessionAccount()),
      );
      ctx.versions.versions.set("user-1", 1);
      await executeTask(ctx.container.get(AccessVersions).changed(["user-1"]));

      await expect(
        sessions.handshake({ token: accessToken }),
      ).rejects.toBeInstanceOf(HttpError);
      vi.spyOn(ctx.versions, "versionsOf").mockReturnValue(
        TE.left(new Error("database down")),
      );
      await expect(
        sessions.handshake({ token: accessToken }),
      ).rejects.toMatchObject({ status: 401 });
    });

    it.each([
      ["no auth", undefined],
      ["no token", {}],
      ["an empty token", { token: "" }],
      ["a token that isn't a string", { token: 1 }],
      ["a token that isn't ours", { token: "not-a-jwt" }],
    ])("Should refuse a handshake with %s", async (_, auth) => {
      await expect(sessions.handshake(auth)).rejects.toMatchObject({
        status: 401,
      });
    });
  });

  it("Should give the app's errors", () => {
    expect(sessions.errors.accessChanged()).toBeInstanceOf(AccessChanged);
  });
});
