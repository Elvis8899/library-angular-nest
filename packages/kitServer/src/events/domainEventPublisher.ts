import { z } from "zod";
import { FPF, TE } from "../application/monads.js";
import { validateWith } from "../application/validateWith.js";
import { Logger } from "../logger/logger.js";
import { commandDoneKey } from "./afterCommand.js";
import type { DomainEvent } from "./domainEvents.js";

type Listener = (payload: unknown) => unknown;

/**
 * Hands the app's events, and the commands' announcements, to their
 * subscribers (`subscribeAll`), waiting for them all, so what they do is
 * done when the request answers; their errors are logged, not returned.
 * Each event is checked against the app's schema of its events first
 * (`DomainEvents`), given by its provider.
 */
export class DomainEventPublisher {
  private readonly listeners = new Map<string, Listener[]>();
  private readonly logger: Logger;

  constructor(
    logger: Logger,
    private readonly schema: z.ZodType<DomainEvent>,
  ) {
    // The name Nest's event emitter logged its subscribers' errors under
    this.logger = logger.withContext("Event");
  }

  /** Runs the listener on each event or announcement under that key. */
  subscribe(key: string, listener: Listener): void {
    this.listeners.set(key, [...(this.listeners.get(key) ?? []), listener]);
  }

  publishEvent = (domainEvent: DomainEvent): TE.TaskEither<Error, void> =>
    FPF.pipe(
      domainEvent,
      validateWith(this.schema, "DomainEvent"),
      TE.fromEither,
      TE.chainW((event) =>
        TE.fromTask(() => this.emit(event.eventKey, event.payload)),
      ),
    );

  /**
   * Announces a command that succeeded to its subscribers (`afterCommand`),
   * waiting for them like an event's: its input as given and its answer.
   */
  commandSucceeded = (
    name: string,
    done: { input: unknown; result: unknown },
  ): TE.TaskEither<Error, void> =>
    TE.fromTask(() => this.emit(commandDoneKey(name), done));

  private emit = async (key: string, payload: unknown): Promise<void> => {
    await Promise.all(
      (this.listeners.get(key) ?? []).map(async (listener) => {
        try {
          await listener(payload);
        } catch (error) {
          this.logger.error(error);
        }
      }),
    );
  };
}
