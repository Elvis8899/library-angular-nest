// What the specs share: a logger whose lines they read, and a container
// that runs use cases. Neither built nor published.
import { type Mock, vi } from "vitest";
import { z } from "zod";
import { Container, type Provider } from "./application/container.js";
import { FPF } from "./application/monads.js";
import { logReceived, type RunHook, RunHooks } from "./application/runHooks.js";
import { useCaseRunContext } from "./application/useCase.js";
import { useCaseProviders } from "./application/useCase.providers.js";
import { Clock } from "./clock/clock.js";
import { announcedRuns } from "./events/afterCommand.js";
import { DomainEventPublisher } from "./events/domainEventPublisher.js";
import { Logger } from "./logger/logger.js";
import { uuidProviders } from "./uuid/uuid.providers.js";

const levels = ["trace", "debug", "info", "warn", "error", "fatal"] as const;

/** A pino logger's methods, each a mock. */
export type FakePino = Record<(typeof levels)[number], Mock>;

export const fakePino = (): FakePino =>
  FPF.unsafeCoerce(Object.fromEntries(levels.map((level) => [level, vi.fn()])));

/** A Logger over a fake pino root, and the root to read its lines. */
export const spyLogger = (): { root: FakePino; logger: Logger } => {
  const root = fakePino();
  return { root, logger: new Logger(() => FPF.unsafeCoerce(root)) };
};

/** A clock stopped at 2026-10-21 12:00 UTC. */
export class StoppedClock extends Clock {
  now = () => new Date("2026-10-21T12:00:00Z");
  today = () => "2026-10-21";
}

/** Any event with a key and a payload. */
export const AnyEvent = z.object({
  eventKey: z.string(),
  payload: z.unknown(),
});

/**
 * A container that runs use cases: a logger, the publisher, the stopped
 * clock, UUIDs, UseCases and the run hooks given (by default the request
 * logged and a command's announcement), then the providers given.
 */
export const useCaseContainer = (
  providers: readonly Provider[],
  {
    logger = spyLogger().logger,
    hooks = (events) => [logReceived, announcedRuns(events)],
  }: {
    logger?: Logger;
    hooks?: (events: DomainEventPublisher) => readonly RunHook[];
  } = {},
): Container =>
  new Container(
    [
      { provide: Logger, useValue: logger },
      {
        provide: DomainEventPublisher,
        useValue: new DomainEventPublisher(logger, AnyEvent),
      },
      { provide: Clock, useClass: StoppedClock },
      ...uuidProviders,
      ...useCaseProviders,
    ],
    { prepare: [useCaseRunContext] },
  ).provide(
    {
      provide: RunHooks,
      inject: [DomainEventPublisher],
      useFactory: (events: DomainEventPublisher) => ({ hooks: hooks(events) }),
    },
    ...providers,
  );
