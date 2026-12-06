---
"@elvis8899/kit-server": minor
---

`@elvis8899/kit-server/sessions` closes an open socket when its login's sessions end or its access changes: until now a socket whose user logged out, was deactivated or lost a role went on hearing the live updates until it disconnected by itself (README, "Sessions").

- `AccessVersions.ended(ids)`, beside `changed(ids)`: after a write that ended the sessions (logout, deactivation, a new password, a deletion), where `changed` is now for a change of access alone (a role, a permission). Both hold the new versions, announce them (`announce`), then tell the listeners.
- `AccessVersions.watch(listener)`: hears each `{ userIds, reason: "ended" | "accessChanged" }` after it is held and announced (so an app's `access.changed` reaches the tabs before their sockets close), until the function it returns is called. `hold(ids)` tells nobody.
- `SocketSessions`, one of `sessionProviders`' providers: `opened(socket, claims)` keeps a socket once its handshake passed and it joined its rooms, checking its token again (one whose access moved during the handshake closes at once, `false`); `closed(socket, userId)` forgets it on disconnection. On either reason it closes the login's sockets (`disconnect(true)`): the client refreshes, then connects again with its new access or, refused, goes to the login page. A socket is anything with `disconnect(close?)` and an optional `connected` (Socket.IO's server `Socket` as it is): the kit takes no socket library.
- An access token expiring while its socket is open closes nothing: every change of its login's sessions or access does, and the client refreshes at its next request. Closing at expiry would refresh every idle tab each access token lifetime, keeping its session alive forever.

To migrate an app (the seed's commit is the worked example):

- Every write that ends sessions calls `ended([id])` instead of `changed([id])`: logout, deactivation, deletion, a new password (also where it called `hold`, so the account's other browsers' sockets close; the tab that got new tokens in the answer refreshes and connects again). A change of access alone keeps `changed`.
- The socket gateway takes `SocketSessions` (the live-updates module `uses: [Sessions, SocketSessions]`) and, on each connection: `client.on("disconnect", () => sockets.closed(client, user.sub))`, then joins its rooms, then `await sockets.opened(client, user)`.
- The frontend's live-updates client: on `disconnect` with reason `"io server disconnect"`, which Socket.IO doesn't reconnect, refresh once and connect again; when the API refuses the refresh (an API error with a code), end the session (the login page) instead of connecting.
- An app announcing access changes to its tabs (`announce`) keeps it: the announcement goes out before the sockets close, and its tabs, reconnecting after their refresh, don't need a reconnection of their own (one is harmless).
