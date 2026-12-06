---
"@elvis8899/kit-server": minor
---

`SessionHandshake<Claims>`, what a socket gateway asks of `Sessions`, typed by the app's claims: `constructor(private readonly sessions: SessionHandshake<RequestJWTPayload>, …)`, still `injectable(SocketGateway, [Sessions, …])`. `Sessions.handshake`'s own type is generic, which nothing but a cast stood in for; this one a spec gives as `{ handshake: vi.fn(() => Promise.resolve(claims)) }`. The open sockets the same way, as `Pick<SocketSessions, "opened" | "closed">`.

The apps' gateway specs drop `FPF.unsafeCoerce<object, Sessions>(…)` and `FPF.unsafeCoerce<…, SocketSessions>(…)`, and the gateways call `handshake(auth)` without its type argument.
