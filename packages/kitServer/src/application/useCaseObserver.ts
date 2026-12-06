import { DomainError } from "../domain/domain.errors.js";
import { E } from "./monads.js";
import type { RunHook } from "./runHooks.js";

/** What a use case's run did. */
export interface UseCaseRun {
  name: string;
  command: boolean;
  succeeded: boolean;
  // The keys of the domain events it published, in order
  published: readonly string[];
  // A command that wrote nothing on purpose (nothingChangedRTE)
  changedNothing: boolean;
  // The code of the domain error it failed with, if it did
  failedWith?: string;
  // The input it ran with (none for a query that takes none)
  input?: unknown;
}

/**
 * Told of every run, after it ends (`observedRuns`). The app's does
 * nothing; specs bind `runChecks(…)` from `@elvis8899/kit-server/testing`,
 * which checks every command that succeeded announced its change
 * (`changeCheck`) and every refusal is one its route documents
 * (`routeErrorCheck`).
 */
export abstract class UseCaseObserver {
  abstract ran(run: UseCaseRun): void;
}

/** Tells the observer each run, once it ended: the last hook, which
 * `useCaseRuntime` adds after the app's. */
export const observedRuns =
  (observer: UseCaseObserver): RunHook =>
  ({ name, command, given }) =>
  ({ result, published, changedNothing }) => {
    observer.ran({
      name,
      command,
      succeeded: E.isRight(result),
      published,
      changedNothing,
      ...(given !== undefined && { input: given }),
      ...(E.isLeft(result) &&
        result.left instanceof DomainError && {
          failedWith: result.left.code,
        }),
    });
  };
