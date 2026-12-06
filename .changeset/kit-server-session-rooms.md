---
"@elvis8899/kit-server": minor
---

A message to a login's tabs can leave one session out. `SocketSessions.opened(socket, claims)` joins the socket to its login's room and its session's (`sessionRoomsOf(claims)`: `userRoom(sub)`, `user:<id>`, and `sessionRoom(sid)`, `session:<sid>`, when the token carries one), when the socket has a `join` (Socket.IO's does; `SessionSocket.join` is optional, so a socket without rooms joins none). `toUsers(server, userIds, { except })` sends to the logins' rooms but the spared session's (`server.to(…).except(…)`, any server of that shape), and answers undefined for no logins, where Socket.IO's `to([])` would send to everyone.

That is where `sessionProviders`' `announce` goes: carry `change.except?.sid` in the app's event, and its subscriber sends `toUsers(server, userIds, { except: { sid } })?.emit("access.changed")`, so every tab hears it but the one whose answer carries its new tokens.

Grupo Terra: `socketRooms.ts`' `userRoom` and `sessionRoom` and their `join` in `handleConnection` go (the kit joins them), and `handleAccessChanged` sends with `toUsers(this.server, userIds, { except: { sid: spared } })?.emit(ACCESS_CHANGED)`, without its own empty-list guard. Its rooms keep their names.
