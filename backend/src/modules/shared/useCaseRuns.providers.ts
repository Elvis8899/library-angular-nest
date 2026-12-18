import {
  announcedRuns,
  logReceived,
  Provider,
  useCaseRuntime,
} from "@elvis8899/kit-server";
import { Metrics, timedRuns } from "@elvis8899/kit-server/metrics";
import { AuditLog } from "@shared/audit/auditLog";
import { auditedRuns } from "@shared/audit/auditedRuns";
import { domainEventPublisherProviders } from "@shared/domainEventPublisher/domainEventPublisher.providers";
import { loggerProviders } from "@shared/logger/logger.providers";
import { metricsProviders } from "@shared/metrics/metrics.providers";

/**
 * What every container that runs use cases provides, the app's and the
 * handler specs': the logger, the metrics, the events, and the kit's
 * runtime (the use cases and their observer, the UUIDs) with the app's
 * hooks of every run, in order: the request logged, then, once the
 * pipeline ended, a command that succeeded audited and announced to its
 * subscribers and the run timed with its outcome (the audit and the
 * announcement included); the kit tells the observer last (the specs'
 * checks). The audit log and the clock each one gives its own (the specs
 * their fakes); every container prepares the use cases it builds with
 * their run.
 */
export const useCaseRunProviders: readonly Provider[] = [
  ...loggerProviders,
  ...metricsProviders,
  ...domainEventPublisherProviders,
  ...useCaseRuntime([AuditLog, Metrics], (auditLog, metrics, { events }) => [
    logReceived,
    auditedRuns(auditLog),
    announcedRuns(events),
    timedRuns(metrics),
  ]),
];
