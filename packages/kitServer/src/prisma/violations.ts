import { z } from "zod";
import { FPF, O } from "../application/monads.js";
import type { UniqueKeys } from "../database/uniqueKeys.js";
import { unknownException } from "../database/unknownException.js";

// What these read is the shape of Prisma 7's errors through its pg adapter,
// never Prisma's classes: the kit imports nothing of Prisma

// A write that broke a unique constraint: the index name is the reliable
// part
const UniqueViolation = z.object({
  code: z.literal("P2002"),
  meta: z.object({
    driverAdapterError: z.object({
      cause: z.object({ constraint: z.object({ index: z.string() }) }),
    }),
  }),
});

// A write whose foreign key points to a missing row
const ForeignKeyViolation = z.object({ code: z.literal("P2003") });

/** The unique index a failed write broke, if that's why it failed. Reads
 * the cause `unknownException` keeps (Prisma's error). */
export const violatedUniqueIndex = (error: Error): O.Option<string> => {
  const violation = UniqueViolation.safeParse(error.cause);
  return violation.success
    ? O.some(violation.data.meta.driverAdapterError.cause.constraint.index)
    : O.none;
};

/**
 * Replaces the 500 for a broken unique index with its domain error, e.g.
 * `{ User_email_key: userEmailAlreadyExistsException }`. Commands check
 * uniqueness first; this answers a write that raced another past the check.
 */
export const mapUniqueViolations =
  (conflicts: Partial<Record<string, () => Error>>) =>
  (error: Error): Error =>
    FPF.pipe(
      violatedUniqueIndex(error),
      O.chain((index) => O.fromNullable(conflicts[index])),
      O.match(
        () => error,
        (conflict) => conflict(),
      ),
    );

/**
 * The unique index behind each of a row's keys, as the conflicts
 * `mapUniqueViolations` takes: a key without its index doesn't compile.
 * Spread it beside the indexes that only guard races (`*Changed`).
 */
export const indexesOf = <T, K extends string>(
  keys: UniqueKeys<T, K>,
  indexes: Readonly<Record<K, string>>,
): Record<string, () => Error> =>
  Object.fromEntries(
    Object.entries<string>(indexes).map(([name, index]) => [
      index,
      keys[FPF.unsafeCoerce<string, K>(name)].error,
    ]),
  );

/**
 * Replaces the 500 for a write pointing to a row that's gone with the
 * domain error `missing`: commands check the row first; this answers a
 * write that raced its deletion. Compose it with `mapUniqueViolations`
 * (`FPF.flow(mapUniqueViolations(…), mapForeignKeyViolation(…))`).
 */
export const mapForeignKeyViolation =
  (missing: () => Error) =>
  (error: Error): Error =>
    ForeignKeyViolation.safeParse(error.cause).success ? missing() : error;

/**
 * For writes inside a transaction, whose errors are Prisma's own, not yet
 * wrapped: rethrows one `conflicts` maps (`mapUniqueViolations`,
 * `mapForeignKeyViolation`, or both) as its domain error, which rolls the
 * transaction back and is its task's error, so no caller names the
 * module's indexes; anything else as it was.
 *
 *   await writeAll(tx, writes).catch(rethrowConflicts(mapMachineViolations));
 */
export const rethrowConflicts =
  (conflicts: (error: Error) => Error) =>
  (error: unknown): never => {
    // Read as unknownException keeps it, the cause being Prisma's error
    const wrapped = unknownException(error);
    const mapped = conflicts(wrapped);
    throw mapped === wrapped ? error : mapped;
  };
