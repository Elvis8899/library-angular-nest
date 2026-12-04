import { Logger } from "@elvis8899/kit-server";
import { Metrics } from "@shared/metrics/metrics";
import { startMetricsServer } from "@shared/metrics/metricsServer";
import { createApp } from "@src/app.setup";
import { get } from "env-var";
import { collectDefaultMetrics } from "prom-client";

// Everything except listening lives in app.setup.ts, which the e2e tests use
async function bootstrap() {
  const app = await createApp({});
  const logger = app.container.get(Logger);

  const host = process.env.HOST || "0.0.0.0";
  const port = Number(process.env.PORT || 3000);
  await app.listen(port, host);

  // Prometheus scrapes it on the Docker network; nginx never proxies it
  const metrics = app.container.get(Metrics);
  collectDefaultMetrics({ register: metrics.registry });
  const metricsPort = get("METRICS_PORT").default(9464).asPortNumber();
  const metricsServer = await startMetricsServer(
    metrics.registry,
    metricsPort,
    host,
  );

  // A deploy stops the container: the requests being answered finish, the
  // sockets and the database's connections close, then the process ends
  // with the signal, as it would have without the handler
  const shutDown = (signal: NodeJS.Signals) => {
    logger.info(`${signal} received, closing`);
    metricsServer.close();
    app.close().then(
      () => process.kill(process.pid, signal),
      (error: unknown) => {
        logger.error(error);
        process.exit(1);
      },
    );
  };
  process.once("SIGTERM", shutDown);
  process.once("SIGINT", shutDown);

  logger.info(`API is listening on port ${String(port)}`);
  logger.info(`Metrics are on port ${String(metricsPort)}`);
}

bootstrap().catch((error: unknown) => {
  /* eslint-disable-next-line no-console -- Main file - cant use logger */
  console.error(error);
  process.exit(1);
});
