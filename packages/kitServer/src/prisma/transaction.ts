import { FPF, TE } from "../application/monads.js";
import { unknownException } from "../database/unknownException.js";
import { DomainError } from "../domain/domain.errors.js";

/** A client that runs writes in one transaction, as Prisma's does: an
 * extended client too. */
export interface TransactionRunner {
  $transaction(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- whatever the client's transaction is, its writes take it
    write: (tx: any) => Promise<unknown>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- and its options, whatever they are
    ...options: any[]
  ): Promise<unknown>;
}

/** What a client's transaction hands its writes (`Prisma.TransactionClient`
 * for the generated client, the extended one's for an extended client). */
export type TransactionOf<Db> = Db extends {
  $transaction(
    write: (tx: infer Tx) => Promise<unknown>,
    ...options: never[]
  ): Promise<unknown>;
}
  ? Tx
  : never;

// Domain errors thrown inside a transaction are passed through as-is
const transactionErrorException = (error: unknown): Error =>
  error instanceof DomainError ? error : unknownException(error);

/**
 * Runs writes in one transaction: `transactionTask(this.prisma, async (tx)
 * => …)`. A domain error the writes throw (a conditional write's
 * `*.changed`) rolls it back and is the task's error; anything else is a
 * 500 (`unknownException`, Prisma's error its cause).
 */
export const transactionTask = <Db extends TransactionRunner, T>(
  db: Db,
  write: (tx: TransactionOf<Db>) => Promise<T>,
): TE.TaskEither<Error, T> =>
  TE.tryCatch(
    // What the writes answer, as Db's $transaction gives it back
    () =>
      FPF.unsafeCoerce<Promise<unknown>, Promise<T>>(db.$transaction(write)),
    transactionErrorException,
  );

/**
 * A conditional write (`updateMany` where the row still holds what was
 * read) that matched nothing: the row changed meanwhile, so the transaction
 * stops with `changed`.
 */
export const ensureWritten = (
  { count }: { count: number },
  changed: () => Error,
): void => {
  if (count === 0) throw changed();
};
