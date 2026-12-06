import {
  announcedRuns,
  logReceived,
  observedRuns,
  Provider,
  useCaseRuntime,
} from "@elvis8899/kit-server";
import { AuditLog } from "@shared/audit/auditLog";
import { auditedRuns } from "@shared/audit/auditedRuns";
import { domainEventPublisherProviders } from "@shared/domainEventPublisher/domainEventPublisher.providers";
import { loggerProviders } from "@shared/logger/logger.providers";
import { Metrics, timedRuns } from "@shared/metrics/metrics";
import { metricsProviders } from "@shared/metrics/metrics.providers";

/**
 * What every container that runs use cases provides, the app's and the
 * handler specs': the logger, the metrics, the events, and the kit's
 * runtime (the use cases and their observer, the UUIDs) with the app's
 * hooks of every run, in order: the request logged, then, once the
 * pipeline ended, a command that succeeded audited and announced to its
 * subscribers, the run timed with its outcome (the audit and the
 * announcement included) and, last, the observer told (the specs'
 * checks). The audit log and the clock each one gives its own (the specs
 * their fakes); every container prepares the use cases it builds with
 * their run.
 */
export const useCaseRunProviders: readonly Provider[] = [
  ...loggerProviders,
  ...metricsProviders,
  ...domainEventPublisherProviders,
  ...useCaseRuntime(
    [AuditLog, Metrics],
    (auditLog, metrics, { events, observer }) => [
      logReceived,
      auditedRuns(auditLog),
      announcedRuns(events),
      timedRuns(metrics),
      observedRuns(observer),
    ],
  ),
];
