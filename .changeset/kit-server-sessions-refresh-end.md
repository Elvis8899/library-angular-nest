---
"@elvis8899/kit-server": minor
---

A refresh is one call, a session can end by itself, and the refresh sessions' stores only store.

- `Sessions.refresh(token, { find, mayRefresh, account })` replaces `refreshClaims` and `rotate`. It checks the token, finds its account, asks whether it may refresh, rotates the session and answers `{ user, tokens, sid, replayed }`, `replayed` when the token was the one the last refresh had just replaced.
- `RefreshSessionStore.rotate` answers `"rotated" | "replayed" | "refused"` instead of a boolean.
- `PrismaRefreshSessions` (`/prisma`) is that store over an app's Prisma model. `MemoryRefreshSessions` gains `held()`.
- `Sessions.end({ sub, sid })` ends the session an access token names, its login's others going on: logging out of one device. Its refresh tokens are refused for good, its access tokens at once (after a restart of the API, only once they expire, `accessTokenTtl` at most), and its sockets close. Logging out everywhere is as before: the app's write that moves both versions, then `AccessVersions.ended([userId])`.

Breaks, and what an app changes:

- Its refresh command calls `this.sessions.refresh(refreshToken, { find: this.users.findById, mayRefresh: (user) => user.active, account: sessionAccountOf })`, a pipeline's step as it is (no `perform`), instead of `refreshClaims`, its own lookup and `rotate`. An audit note of a replay moves there, from `replayed`.
- Its database adapter becomes `class RealRefreshSessionRepository extends PrismaRefreshSessions { constructor(prisma: PrismaService) { super(() => prisma.refreshSession); } }`. Any other `RefreshSessionStore` answers the three outcomes.
- Its fake store goes, for `MemoryRefreshSessions` in the port binding and the specs.
- Gone from `/sessions`: `rotatedSession`, `rotationUpdates` and `RefreshClaims`, now the stores' and the sessions' own.
- A port suite expects the outcomes instead of true and false.
- An app that listens with `AccessVersions.watch` itself reads the change's new `only`, the one session that ended.
