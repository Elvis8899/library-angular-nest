import { Logger } from "@elvis8899/kit-server";
import { getLoggerOptions, loggerEnv } from "@shared/logger/logger.config";
import { HttpLogger, pinoHttp } from "pino-http";

let http: HttpLogger | undefined;

/** The app's one pino-http instance, whose logger is the root of every
 * other: built on first use, since a transport is a worker thread. */
export const httpLogger = (): HttpLogger => {
  http ??= pinoHttp(getLoggerOptions(loggerEnv));
  return http;
};

/** The app's logger, its lines under no context: the container's (Logger),
 * and what a spec logs with. */
export const appLogger = (): Logger => new Logger(() => httpLogger().logger);
