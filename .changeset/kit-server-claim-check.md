---
"@elvis8899/kit-server": minor
---

`ClaimCheck`, the app's own check of an access token's claims against what sent it, which every request's check and every socket's handshake ask alike: `sessionProviders({ …, claimCheck: SchoolClaims })`, a class the container builds with the app's providers (bound as `ClaimCheck`), whose `accepts(claims, { headers })` answers whether the token may open this host. It runs after the token verifies and before its access version is read; false refuses the token as an invalid one, an uncoded 401 (the handshake refused), as before.

```ts
export class SchoolClaims extends ClaimCheck<AuthClaims> {
  constructor(private readonly schools: SchoolResolver) {
    super();
  }
  async accepts(claims: AuthClaims & AccessClaims, { headers }: ClaimRequest) {
    const school = await this.schools.schoolFor(headers.host);
    return O.isSome(school) && claims.sch === school.value.id;
  }
}
injectable(SchoolClaims, [SchoolResolver]);
```

`Sessions.verifyAccess(token, request?)` and `Sessions.handshake(auth, request?)` take what sent the token (`ClaimRequest`, its `headers`: Fastify's request, or Socket.IO's `socket.handshake`), which `AccessTokenCheck` passes itself. Without a `claimCheck` nothing changes; with one, a call that gives no request is checked against no headers.

Quintal: `SchoolClaims` in place of `schoolCheck` (drop it from `createApp`'s `checks`) and of the gateway's `authenticate` wrapper, which calls `this.sessions.handshake(socket.handshake.auth, socket.handshake)` and keeps the claims' `sch`; the auth module's `uses` gain `SchoolResolver`.
