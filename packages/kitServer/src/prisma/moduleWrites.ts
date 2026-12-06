import type { E } from "../application/monads.js";

/**
 * The two adapters of what another module's transaction writes into a
 * module's tables (`<x>Writes.ts` in its `database/`): `"prisma"`, its
 * writes in that transaction, and `"fake"`, the same writes in its fake,
 * through which the other modules' fakes write.
 */
export type WritesSide = "prisma" | "fake";

/** How a write that can't be refused ends: a Promise in the transaction,
 * the value itself in the fake. */
export type Written<Side extends WritesSide, T = void> = Side extends "prisma"
  ? Promise<T>
  : T;

/** How a write that can be refused ends: a Promise rejected with the
 * refusal (a domain error, rolling the transaction back) in the
 * transaction, an Either in the fake. */
export type Refusable<Side extends WritesSide, T = void> = Side extends "prisma"
  ? Promise<T>
  : E.Either<Error, T>;
