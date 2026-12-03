import {
  announcedRuns,
  DomainEventPublisher,
  factory,
  logReceived,
  observedRuns,
  Preparation,
  Provider,
  RunHooks,
  UseCaseObserver,
  useCaseProviders,
  useCaseRunContext,
  uuidProviders,
} from "@elvis8899/kit-server";
import { AuditLog } from "@shared/audit/auditLog";
import { auditedRuns } from "@shared/audit/auditedRuns";
import { domainEventPublisherProviders } from "@shared/domainEventPublisher/domainEventPublisher.providers";
import { loggerProviders } from "@shared/logger/logger.providers";
import { Metrics, timedRuns } from "@shared/metrics/metrics";
import { metricsProviders } from "@shared/metrics/metrics.providers";

/**
 * The app's hooks of every use case's run, in order: the request logged,
 * then, once the pipeline ended, a command that succeeded audited and
 * announced to its subscribers, the run timed with its outcome (the audit
 * and the announcement included) and, last, the observer told (the specs'
 * checks).
 */
export const appRunHooks = factory(
  RunHooks,
  [AuditLog, DomainEventPublisher, Metrics, UseCaseObserver],
  (auditLog, events, metrics, observer) => ({
    hooks: [
      logReceived,
      auditedRuns(auditLog),
      announcedRuns(events),
      timedRuns(metrics),
      observedRuns(observer),
    ],
  }),
);

/**
 * What every container that runs use cases provides, the app's and the
 * handler specs': the logger, the metrics, the use cases and their
 * observer, the UUIDs, the events and the runs' hooks. The audit log and
 * the clock each one gives its own (the specs their fakes).
 */
export const useCaseRunProviders: readonly Provider[] = [
  ...loggerProviders,
  ...metricsProviders,
  ...useCaseProviders,
  ...uuidProviders,
  ...domainEventPublisherProviders,
  appRunHooks,
];

/** What such a container gives each use case once built: its run. */
export const useCasePreparations: readonly Preparation[] = [useCaseRunContext];
