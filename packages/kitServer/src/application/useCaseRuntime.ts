import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import { uuidProviders } from "../uuid/uuid.providers.js";
import type { Provider, Tokens } from "./container.js";
import { FPF } from "./monads.js";
import { type RunHook, RunHooks } from "./runHooks.js";
import { useCaseProviders } from "./useCase.providers.js";
import { UseCaseObserver } from "./useCaseObserver.js";

/** What every app's hooks may take besides its own tokens: the publisher
 * (`announcedRuns`) and the runs' observer (`observedRuns`). */
export interface RunParts {
  events: DomainEventPublisher;
  observer: UseCaseObserver;
}

/**
 * What running use cases takes besides the app's logger, publisher and
 * clock: `UseCases`, a silent `UseCaseObserver` (the specs give their own),
 * the UUIDs and the runs' hooks, in order, made from the tokens given and
 * the publisher and observer:
 *
 *   useCaseRuntime([AuditLog, Metrics], (audit, metrics, { events, observer }) => [
 *     logReceived, auditedRuns(audit), announcedRuns(events), timedRuns(metrics), observedRuns(observer),
 *   ])
 *
 * Every container prepares the use cases it builds with them
 * (`useCaseRunContext`), so the app's container and its specs' need
 * nothing else.
 */
export const useCaseRuntime = <D extends readonly unknown[]>(
  inject: Tokens<D>,
  hooks: (...args: [...D, RunParts]) => readonly RunHook[],
): readonly Provider[] => [
  ...useCaseProviders,
  ...uuidProviders,
  {
    provide: RunHooks,
    inject: [...inject, DomainEventPublisher, UseCaseObserver],
    useFactory: (...given: unknown[]) => {
      const own = given.slice(0, inject.length);
      const [events, observer] = given.slice(inject.length);
      return {
        hooks: hooks(
          ...FPF.unsafeCoerce<unknown[], D>(own),
          FPF.unsafeCoerce<object, RunParts>({ events, observer }),
        ),
      };
    },
  },
];
