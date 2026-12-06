---
"@elvis8899/kit-server": minor
---

`MemoryRefreshSessions`, the refresh sessions in memory, is exported from `@elvis8899/kit-server/sessions`, so an app's port binding in `src/` names it as its fake: `portBinding({ port: RefreshSessionStore, real: RealRefreshSessionRepository, fake: MemoryRefreshSessions })`. `/testing` still exports it, the same class.

An app that kept its own fake over `rotatedSession` (a `FakeRefreshSessionRepository` on `FakeRows`, with its own row schema) deletes it and names the kit's in its `refreshSession.ports.ts`; its specs read the sessions with `get(MemoryRefreshSessions)` and `find(id)`. An app that bound the store by hand in its harnesses (the seed's `handlerModule.ts` and `repositorySuite.ts`) declares the port binding instead, and the harnesses find it with the others.
