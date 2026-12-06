// What the specs share: a logger whose lines they read, a container that
// runs use cases, and one with a login's sessions. Neither built nor
// published.
import { vi, type Mock } from "vitest";
import { z } from "zod";
import { Container, type Provider } from "./application/container.js";
import { FPF, TE } from "./application/monads.js";
import { logReceived, type RunHook } from "./application/runHooks.js";
import { useCaseRuntime } from "./application/useCaseRuntime.js";
import { Clock } from "./clock/clock.js";
import { announcedRuns } from "./events/afterCommand.js";
import { DomainEventPublisher } from "./events/domainEventPublisher.js";
import { Logger } from "./logger/logger.js";
import { AccessVersionStore } from "./sessions/accessVersions.js";
import { MemoryRefreshSessions } from "./sessions/memoryRefreshSessions.js";
import { RefreshSessionStore } from "./sessions/refreshSessions.js";
import {
  sessionProviders,
  type SessionProviderOptions,
} from "./sessions/sessionProviders.js";
import type { SessionAccount, SessionSettings } from "./sessions/sessions.js";
import { RealUUIDGeneratorService } from "./uuid/realUUIDGenerator.service.js";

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
 * clock and the runtime (`useCaseRuntime`) with the run hooks given (by
 * default the request logged and a command's announcement), then the
 * providers given.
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
  new Container([
    { provide: Logger, useValue: logger },
    {
      provide: DomainEventPublisher,
      useValue: new DomainEventPublisher(logger, AnyEvent),
    },
    { provide: Clock, useClass: StoppedClock },
    ...useCaseRuntime([], ({ events }) => hooks(events)),
  ]).provide(...providers);

/** The sessions' settings in the specs. */
export const sessionSettings: SessionSettings = {
  secret: "an-access-secret-of-thirty-two-chars",
  refreshSecret: "a-refresh-secret-of-thirty-two-chars",
  audience: "library",
  issuer: "kit",
  accessTokenTtl: 3600,
  refreshTokenTtl: 86400,
};

export class SessionEnded extends Error {}
export class AccessChanged extends Error {}

/** The sessions' refusals, as an app's errors. */
export const sessionErrors = {
  sessionEnded: () => new SessionEnded(),
  accessChanged: () => new AccessChanged(),
};

/** A clock the specs move, from 2026-10-21 12:00 UTC. */
export class MovingClock extends Clock {
  private instant = new Date("2026-10-21T12:00:00Z");
  now = () => new Date(this.instant);
  today = () => "2026-10-21";
  /** Moves it on by some seconds. */
  pass(seconds: number): void {
    this.instant = new Date(this.instant.getTime() + seconds * 1000);
  }
}

/** The accounts' access versions, which the specs set, counting reads. */
export class AccessVersionRows extends AccessVersionStore {
  readonly versions = new Map<string, number>();
  reads = 0;
  versionsOf = (
    userIds: readonly string[],
  ): TE.TaskEither<Error, ReadonlyMap<string, number>> => {
    this.reads += 1;
    const versions = new Map<string, number>();
    for (const id of userIds) {
      const version = this.versions.get(id);
      if (version !== undefined) versions.set(id, version);
    }
    return TE.right(versions);
  };
}

/** An account as the sessions see it, at version 0. */
export const sessionAccount = (
  changes: Partial<SessionAccount<{ email: string }>> = {},
): SessionAccount<{ email: string }> => ({
  id: "user-1",
  tokenVersion: 0,
  accessVersion: 0,
  claims: { email: "ana@example.com" },
  ...changes,
});

/** The sessions' providers over memory stores, a moving clock and a
 * publisher, with the stores to read and set. */
export const sessionsContainer = (
  options: Partial<SessionProviderOptions> = {},
) => {
  const store = new MemoryRefreshSessions();
  const versions = new AccessVersionRows();
  const clock = new MovingClock();
  const events = new DomainEventPublisher(spyLogger().logger, AnyEvent);
  const container = new Container([
    ...sessionProviders({
      settings: sessionSettings,
      errors: sessionErrors,
      ...options,
    }),
    { provide: RefreshSessionStore, useValue: store },
    { provide: AccessVersionStore, useValue: versions },
    { provide: Clock, useValue: clock },
    { provide: DomainEventPublisher, useValue: events },
    RealUUIDGeneratorService,
  ]);
  return { container, store, versions, clock, events };
};
