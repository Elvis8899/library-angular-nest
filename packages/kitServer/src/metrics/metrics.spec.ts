import fastify from "fastify";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { E, FPF } from "../application/monads.js";
import { domainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import { spyLogger } from "../specHelpers.js";
import { requestsTo, useCaseRuns } from "../testing/metrics.js";
import * as entry from "./index.js";
import {
  Metrics,
  observeRequests,
  serveMetrics,
  storageRequests,
  timedRuns,
} from "./index.js";

class Taken extends domainError(
  DomainErrorKindEnum.Conflict,
  "thing.taken",
  "Taken",
) {}

// A metric's line as Prometheus reads it
const lineOf = async ({ registry }: Metrics, series: string) =>
  (await registry.metrics())
    .split("\n")
    .find((line) => line.startsWith(`${series} `));

describe("Metrics", () => {
  it("Should export what an app feeds and serves", () => {
    expect(Object.keys(entry).sort()).toEqual([
      "Metrics",
      "observeRequests",
      "serveMetrics",
      "storageRequests",
      "timedRuns",
    ]);
  });

  it("Should count requests by route pattern, unmatched ones together", async () => {
    const metrics = new Metrics();
    const api = fastify();
    observeRequests(api, metrics);
    api.get("/users/:id", (_, reply) => reply.send({}));
    api.get("/broken", () => Promise.reject(new Error("broken")));

    for (const url of ["/users/1", "/users/2", "/nowhere", "/broken"])
      await api.inject(url);

    expect([
      await requestsTo(metrics, "GET", "/users/:id"),
      await requestsTo(metrics, "GET", "unmatched"),
      await requestsTo(metrics, "GET", "/broken"),
      await requestsTo(metrics, "POST", "/users/:id"),
      await lineOf(metrics, "http_server_errors_total"),
    ]).toEqual([
      { "200": 2 },
      { "404": 1 },
      { "500": 1 },
      {},
      "http_server_errors_total 1",
    ]);
  });

  it("Should time each run with its outcome: ok, the domain error's kind or error", async () => {
    const metrics = new Metrics();
    const { logger } = spyLogger();
    const run = async (result: E.Either<Error, unknown>) =>
      timedRuns(metrics)({
        name: "RenameThing",
        command: true,
        logged: undefined,
        given: undefined,
        logger,
      })?.({ result, published: [], changedNothing: false });

    await run(E.right(1));
    await run(E.right(2));
    await run(E.left(new Taken()));
    await run(E.left(new Error("down")));

    expect(await useCaseRuns(metrics, "RenameThing")).toEqual({
      ok: 2,
      conflict: 1,
      error: 1,
    });
    expect(await lineOf(metrics, "use_case_conflicts_total")).toBe(
      "use_case_conflicts_total 1",
    );
  });

  it("Should have the counts an alert watches at 0 from the start", async () => {
    const metrics = new Metrics({ watched: { Login: ["unauthorized"] } });

    expect([
      await useCaseRuns(metrics, "Login"),
      await lineOf(metrics, "http_server_errors_total"),
      await lineOf(metrics, "use_case_conflicts_total"),
    ]).toEqual([
      { unauthorized: 0 },
      "http_server_errors_total 0",
      "use_case_conflicts_total 0",
    ]);
  });

  it("Should count what the app counts of its own, and the storage's requests", async () => {
    const metrics = new Metrics();
    const countPush = metrics.counter({
      name: "push_notifications_total",
      help: "Push notifications",
      labels: ["outcome"],
      from0: [{ outcome: "failed" }],
    });
    const onRequest = storageRequests(metrics);

    countPush({ outcome: "sent" });
    onRequest("get", "missing");

    const storage = "file_storage_requests_total";
    expect(
      await Promise.all(
        [
          'push_notifications_total{outcome="sent"}',
          'push_notifications_total{outcome="failed"}',
          `${storage}{operation="get",outcome="missing"}`,
          `${storage}{operation="put",outcome="error"}`,
          `${storage}{operation="put",outcome="missing"}`,
        ].map((series) => lineOf(metrics, series)),
      ),
    ).toEqual([
      'push_notifications_total{outcome="sent"} 1',
      'push_notifications_total{outcome="failed"} 0',
      `${storage}{operation="get",outcome="missing"} 1`,
      `${storage}{operation="put",outcome="error"} 0`,
      undefined,
    ]);
  });

  it("Should read none of a metric that isn't there", async () => {
    expect(
      await useCaseRuns(
        { registry: { getSingleMetric: () => undefined } },
        "X",
      ),
    ).toEqual({});
  });
});

describe("serveMetrics", () => {
  const serving = async (
    metrics: Metrics,
    check: (url: string, port: number) => Promise<void>,
  ) => {
    const server = await serveMetrics(metrics, { port: 0, host: "127.0.0.1" });
    const { port } = FPF.unsafeCoerce<unknown, AddressInfo>(server.address());
    try {
      await check(`http://127.0.0.1:${String(port)}`, port);
    } finally {
      server.close();
    }
  };

  it("Should serve the app's and the process' metrics at /metrics, and nothing else", async () => {
    const metrics = new Metrics();
    metrics.observeRequest("GET", "/check", 200, 0.01);

    await serving(metrics, async (url) => {
      const [scrape, other, posted] = await Promise.all([
        fetch(`${url}/metrics`),
        fetch(`${url}/v1/users`),
        fetch(`${url}/metrics`, { method: "POST" }),
      ]);
      const body = await scrape.text();

      expect(scrape.headers.get("content-type")).toBe(
        metrics.registry.contentType,
      );
      expect(body).toContain(
        'http_request_duration_seconds_count{method="GET",route="/check",status="200"} 1',
      );
      expect(body).toContain("process_cpu_seconds_total");
      expect([scrape.status, other.status, posted.status]).toEqual([
        200, 404, 404,
      ]);
    });
  });

  it("Should answer 500 when the metrics can't be read", async () => {
    const metrics = new Metrics();
    metrics.registry.metrics = () => Promise.reject(new Error("broken"));

    await serving(metrics, async (url) => {
      expect((await fetch(`${url}/metrics`)).status).toBe(500);
    });
  });

  it("Should fail when the port is taken", async () => {
    await serving(new Metrics(), async (_, port) => {
      await expect(
        serveMetrics(new Metrics(), { port, host: "127.0.0.1" }),
      ).rejects.toMatchObject({ code: "EADDRINUSE" });
    });
  });
});
