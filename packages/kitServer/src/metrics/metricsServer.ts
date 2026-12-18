import { createServer, type Server } from "node:http";
import { collectDefaultMetrics } from "prom-client";
import type { Metrics } from "./metrics.js";

/**
 * Serves `GET /metrics` for Prometheus, the process' own metrics included
 * (memory, event loop, GC), on a port of its own, which the app's proxy
 * never forwards: only what shares its network scrapes it, so it needs no
 * token. Once per `Metrics`; answers the server, which the app closes as it
 * stops.
 */
export const serveMetrics = (
  { registry }: Metrics,
  { port, host }: { port: number; host: string },
): Promise<Server> => {
  collectDefaultMetrics({ register: registry });
  const server = createServer((request, response) => {
    if (request.method !== "GET" || request.url !== "/metrics") {
      response.writeHead(404).end();
      return;
    }
    registry.metrics().then(
      (body) => {
        response.writeHead(200, { "Content-Type": registry.contentType });
        response.end(body);
      },
      () => {
        response.writeHead(500).end();
      },
    );
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      resolve(server);
    });
  });
};
