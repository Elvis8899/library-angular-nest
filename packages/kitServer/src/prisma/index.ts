// @elvis8899/kit-server/prisma: the database helpers of an app on Prisma 7
// (its pg adapter). Structural: each reads the shape of the client it's
// given (a model's delegate, `$transaction`, `$executeRawUnsafe`) and of
// Prisma's errors, and imports nothing of Prisma, so an extended client
// works as the generated one does, and the kit takes no Prisma dependency.

export type { Refusable, WritesSide, Written } from "./moduleWrites.js";
export { PrismaAuditLog, type AuditRows } from "./prismaAuditLog.js";
export {
  PrismaRefreshSessions,
  type RefreshSessionRows,
} from "./prismaRefreshSessions.js";
export { prismaTasks, type PrismaTasks } from "./prismaTasks.js";
export { rowReads, type RowReadsOptions } from "./rowReads.js";
export { rowsOf } from "./rowsOf.js";
export {
  ensureWritten,
  transactionTask,
  type TransactionOf,
  type TransactionRunner,
} from "./transaction.js";
export {
  indexesOf,
  mapForeignKeyViolation,
  mapUniqueViolations,
  rethrowConflicts,
  violatedUniqueIndex,
} from "./violations.js";
