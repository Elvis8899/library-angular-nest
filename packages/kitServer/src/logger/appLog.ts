import { createRequire } from "node:module";
import { join } from "node:path";
import { stdTimeFunctions, type DestinationStream } from "pino";
import { pinoHttp, type HttpLogger, type Options } from "pino-http";
import { Logger } from "./logger.js";
import { hidden } from "./secrets.js";

/** How much is logged: this level and the graver ones. */
export type LogLevel =
  "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

/** What an app chooses of its log. */
export interface AppLogOptions {
  /** The app's, on each line. */
  name: string;
  level: LogLevel;
  /** One readable line each, through `pino-pretty`, which the app
   * installs, instead of JSON; off by default. */
  pretty?: boolean;
  /** Where the lines go instead of stdout (a spec reading them); `pretty`
   * doesn't apply. */
  stream?: DestinationStream;
}

/** The app's log: the requests' and everyone else's lines on one pino. */
export interface AppLog {
  /** What `serveApi` logs each request with (`requestLog`). */
  readonly requestLog: HttpLogger;
  /** The container's `Logger`, its lines under no context. */
  readonly logger: Logger;
}

/**
 * The app's log, JSON lines with the time in ISO, no pid or host: one
 * pino, built when first used, since pretty output is a worker thread.
 *
 *   export const appLog = createAppLog({ name: "my-app", level: "info" });
 *   { provide: Logger, useValue: appLog.logger }
 *   serveApi({ requestLog: appLog.requestLog, … })
 *
 * What it logs of a request never holds its credentials (`logRequests`).
 */
export const createAppLog = ({
  name,
  level,
  pretty = false,
  stream,
}: AppLogOptions): AppLog => {
  let built: HttpLogger | undefined;
  const requestLog = (): HttpLogger => {
    const options: Options = {
      name,
      level,
      formatters: { bindings: (bindings) => ({ name: bindings.name }) },
      timestamp: stdTimeFunctions.isoTime,
      redact: { paths: ['res.headers["set-cookie"]'], censor: hidden },
    };
    built ??= stream
      ? pinoHttp(options, stream)
      : pinoHttp({
          ...options,
          ...(pretty && {
            transport: {
              // The app's own, wherever the kit is installed
              target: createRequire(
                join(process.cwd(), "package.json"),
              ).resolve("pino-pretty"),
              options: { singleLine: true },
            },
          }),
        });
    return built;
  };
  return {
    get requestLog() {
      return requestLog();
    },
    logger: new Logger(() => requestLog().logger),
  };
};
