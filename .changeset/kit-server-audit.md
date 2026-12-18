---
"@elvis8899/kit-server": minor
---

Who changed what, in a new entry, `/audit`: `AuditLog` (the port: `record`, `findPage`), `MemoryAuditLog` for the specs, `auditedRuns` (the run hook, with the `unaudited` commands' names), `keepRequester` (`serveApi`'s `onChecked`), `identifyRequester` (a login's account) and `noteForAudit` (what a run learned and its input doesn't say). `/prisma` gains `PrismaAuditLog`, which an app's adapter extends naming its model. An app whose entries name more than the record (a section) gives its schema to both adapters, which filter by it too.

An app deletes its own copy, its `declare module "@fastify/request-context"` of `requesterId` and `auditNote` included, and imports these (README, "Audit"). The table and its rows stay as they are.
