import { FPF, RTE } from "../application/monads.js";
import { perform } from "../application/perform.js";
import type { Logger } from "../logger/logger.js";
import type { FileStorage } from "./fileStorage.js";

// Says which file stays behind, as the failure itself doesn't name it
const leftBehind =
  (key: string) =>
  ({ logger }: { logger: Logger }): void =>
    logger.warn({ key }, "File left in the storage");

/**
 * Removes a file stored for a row whose write then failed, as that write's
 * `RTE.orElseW`: the write's error stands, whether or not the removal
 * works (the log then names the file left behind).
 */
export const removeUnsavedRTE =
  (storage: FileStorage, key: string) =>
  <U extends { logger: Logger }>(
    error: Error,
  ): RTE.ReaderTaskEither<U, Error, never> =>
    FPF.pipe(
      perform(storage).remove(key),
      RTE.orElseW(() => RTE.fromReader(leftBehind(key))),
      RTE.chainW(() => RTE.left(error)),
    );

/**
 * Removes a file nothing points to any more (none for a null key). Its row
 * has already changed, so a failure is only logged, with the file's key:
 * the file is left behind rather than the request failing.
 */
export const removeUnusedRTE = <U extends { logger: Logger }>(
  storage: FileStorage,
  key: string | null,
): RTE.ReaderTaskEither<U, never, void> =>
  key === null
    ? RTE.right(undefined)
    : FPF.pipe(
        perform(storage).remove(key),
        RTE.orElseW(() => RTE.fromReader(leftBehind(key))),
      );
