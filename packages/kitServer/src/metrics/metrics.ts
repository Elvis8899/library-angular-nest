import type { FastifyInstance } from "fastify";
import { Counter, Histogram, Registry } from "prom-client";
import { E } from "../application/monads.js";
import type { RunHook } from "../application/runHooks.js";
import { DomainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import type {
  StorageOperation,
  StorageOutcome,
} from "../storage/fileStorage.js";

// How a use case ended: "ok", its domain error's kind, or "error"
const outcomeOf = (result: E.Either<Error, unknown>): string => {
  if (E.isRight(result)) return "ok";
  return result.left instanceof DomainError ? result.left.kind : "error";
};

const conflict: string = DomainErrorKindEnum.Conflict;

// Requests are quick; a use case may read a whole dashboard or a file. The
// p95 is interpolated inside a bucket, so they're closer where the slow
// screens fall (0.25 s to 2.5 s)
const httpBuckets = [
  0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 5, 10,
];

/** What an app counts of its own. */
export interface CounterOptions<Labels extends string> {
  /** Ends in `_total`: `push_notifications_total`. */
  name: string;
  help: string;
  labels: readonly Labels[];
  /** The series there at 0 from the start: Prometheus doesn't count the
   * increase a series is born with, so an alert on one would miss its
   * first. */
  from0?: readonly Readonly<Record<Labels, string>>[];
}

/** How the app's metrics differ. */
export interface MetricsOptions {
  /** The outcomes of use cases an alert watches, at 0 from the start:
   * `{ LoginCommand: ["unauthorized", "error"] }`. */
  watched?: Readonly<Record<string, readonly string[]>>;
}

/**
 * The API's Prometheus metrics: `http_request_duration_seconds` (by method,
 * route and status), `http_server_errors_total`,
 * `use_case_duration_seconds` (by use case and outcome) and
 * `use_case_conflicts_total`, and what the app counts of its own. Each
 * instance has its own registry, so containers don't share counts.
 * `observeRequests` and `timedRuns` feed it, `serveMetrics` serves it.
 */
export class Metrics {
  readonly registry = new Registry();

  private readonly httpRequests = new Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP requests, by method, route pattern and status",
    labelNames: ["method", "route", "status"],
    buckets: httpBuckets,
    registers: [this.registry],
  });

  private readonly useCases = new Histogram({
    name: "use_case_duration_seconds",
    help: "Command and query handlers' runs, by name and outcome",
    labelNames: ["use_case", "outcome"],
    buckets: [0.005, ...httpBuckets],
    registers: [this.registry],
  });

  // The histograms have a series per route and status, born with its first
  // error, which Prometheus then doesn't count; these are there at 0
  private readonly countServerError = this.counter({
    name: "http_server_errors_total",
    help: "Requests answered 5xx, whatever the route",
    labels: [],
  });
  private readonly countConflict = this.counter({
    name: "use_case_conflicts_total",
    help: "Commands refused with a conflict, whatever the command",
    labels: [],
  });

  constructor({ watched = {} }: MetricsOptions = {}) {
    for (const [name, outcomes] of Object.entries(watched))
      for (const outcome of outcomes)
        this.useCases.zero({ use_case: name, outcome });
  }

  /** A counter of the app's own, as what counts one more by its labels. */
  counter<Labels extends string>({
    name,
    help,
    labels,
    from0 = [],
  }: CounterOptions<Labels>): (
    labels: Readonly<Record<Labels, string>>,
  ) => void {
    const counter = new Counter<Labels>({
      name,
      help,
      labelNames: labels,
      registers: [this.registry],
    });
    for (const series of from0) counter.inc(series, 0);
    return (series) => {
      counter.inc(series);
    };
  }

  /**
   * @param route the route's pattern (`/v1/users/:id`), never the URL, so
   * ids don't each make a series; undefined for one that matched none
   */
  observeRequest(
    method: string,
    route: string | undefined,
    status: number,
    seconds: number,
  ): void {
    this.httpRequests.observe(
      { method, route: route ?? "unmatched", status: String(status) },
      seconds,
    );
    if (status >= 500) this.countServerError({});
  }

  /** Starts timing a use case; call what it returns with how it ended. */
  startUseCase(name: string): (result: E.Either<Error, unknown>) => void {
    const end = this.useCases.startTimer({ use_case: name });
    return (result) => {
      const outcome = outcomeOf(result);
      end({ outcome });
      if (outcome === conflict) this.countConflict({});
    };
  }
}

/** Times each run with its outcome: `ok`, its domain error's kind or
 * `error`. Last among the hooks, its time has what the others took (the
 * audit, the announcement). */
export const timedRuns =
  (metrics: Metrics): RunHook =>
  ({ name }) => {
    const end = metrics.startUseCase(name);
    return ({ result }) => {
      end(result);
    };
  };

/** Every answered request, by its route's pattern; in `serveApi`'s
 * `setup`. */
export const observeRequests = (
  fastify: FastifyInstance,
  metrics: Metrics,
): void => {
  fastify.addHook("onResponse", (request, reply, done) => {
    metrics.observeRequest(
      request.method,
      request.routeOptions.url,
      reply.statusCode,
      reply.elapsedTime / 1000,
    );
    done();
  });
};

/** The requests to the file storage, as `S3FileStorage`'s `onRequest`:
 * `file_storage_requests_total`, by operation and outcome. Once per
 * `Metrics`. */
export const storageRequests = (
  metrics: Metrics,
): ((operation: StorageOperation, outcome: StorageOutcome) => void) => {
  const count = metrics.counter({
    name: "file_storage_requests_total",
    help: "Requests to the file storage (S3), by operation and outcome: ok, missing (no such file) or error",
    labels: ["operation", "outcome"],
    from0: [
      ...["put", "get", "remove"].flatMap((operation) => [
        { operation, outcome: "ok" },
        { operation, outcome: "error" },
      ]),
      { operation: "get", outcome: "missing" },
    ],
  });
  return (operation, outcome) => {
    count({ operation, outcome });
  };
};
