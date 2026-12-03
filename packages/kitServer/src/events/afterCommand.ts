import type { Token } from "../application/container.js";
import { E } from "../application/monads.js";
import type { RunHook } from "../application/runHooks.js";
import type {
  AnswerOf,
  InputOf,
  UseCaseClass,
} from "../application/useCases.js";
import type { DomainEventPublisher } from "./domainEventPublisher.js";
import type { Subscription } from "./subscriptions.js";

/** What a command that succeeded announces: its input as given and what it
 * answered. */
export interface CommandDone<U extends UseCaseClass> {
  input: InputOf<U>;
  result: AnswerOf<U>;
}

/** The publisher's name for the command named `name`'s announcement. */
export const commandDoneKey = (name: string): string => `command:${name}`;

/**
 * Subscribes a provider to a command, in the app's subscriptions
 * (a module's `subscriptions`, `defineModule`): it runs after each run of it that succeeded and
 * changed something (none that ended in `nothingChangedRTE`), awaited like
 * a domain event's subscribers (its errors are logged, not returned), and
 * takes what the command announces: `afterCommand(ReactivateWorker,
 * Probe, (probe, { input }) => probe.heard(input))`.
 */
export const afterCommand = <U extends UseCaseClass, S>(
  command: U,
  subscriber: Token<S>,
  handle: (subscriber: S, done: CommandDone<U>) => void | Promise<void>,
): Subscription => ({
  key: commandDoneKey(command.name),
  subscriber,
  handle,
});

/**
 * Announces each command that succeeded and changed something (none that
 * ended in `nothingChangedRTE`) to its subscribers (`afterCommand`), with
 * its input as given and its answer, waiting for them.
 */
export const announcedRuns =
  (events: DomainEventPublisher): RunHook =>
  ({ name, command, given }) =>
    command
      ? async ({ result, changedNothing }) => {
          if (E.isLeft(result) || changedNothing) return;
          await events.commandSucceeded(name, {
            input: given,
            result: result.right,
          })();
        }
      : undefined;
