import { factory, Provider } from "@elvis8899/kit-server";
import { Metrics } from "@elvis8899/kit-server/metrics";

/** The API's metrics, the refused and failed logins counted from 0, so the
 * first one is told. */
export const metricsProviders: readonly Provider[] = [
  factory(
    Metrics,
    [],
    () => new Metrics({ watched: { LoginCommand: ["unauthorized", "error"] } }),
  ),
];
