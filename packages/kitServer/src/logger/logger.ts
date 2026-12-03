import type { FastifyInstance } from "fastify";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Logger as Pino } from "pino";
import type { HttpLogger } from "pino-http";

// The request's logger (pino-http's, carrying `req`) while one is handled
const requestLoggers = new AsyncLocalStorage<Pino>();

type Level = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

/**
 * The app's logger: inside a request, its lines carry the request (`req`,
 * with its id), as pino-http logs it; outside one, its root's (the app's
 * pino-http logger, `appLogger`). A
 * `withContext` one adds `context` to each line (a use case's name), and
 * names an error it's given `err`:
 *
 *   logger.info(input, `${name} received`)
 *   logger.error(error)
 */
export class Logger {
  constructor(
    private readonly root: () => Pino,
    private readonly context = "",
  ) {}

  /** The same logger, its lines under this context. */
  withContext(context: string): Logger {
    return new Logger(this.root, context);
  }

  trace(fields: unknown, message?: string): void {
    this.call("trace", fields, message);
  }

  debug(fields: unknown, message?: string): void {
    this.call("debug", fields, message);
  }

  info(fields: unknown, message?: string): void {
    this.call("info", fields, message);
  }

  warn(fields: unknown, message?: string): void {
    this.call("warn", fields, message);
  }

  error(fields: unknown, message?: string): void {
    this.call("error", fields, message);
  }

  fatal(fields: unknown, message?: string): void {
    this.call("fatal", fields, message);
  }

  // As nestjs-pino's PinoLogger wrote them, so the lines keep their fields
  private call(level: Level, first: unknown, message?: string): void {
    const rest = message === undefined ? [] : [message];
    const context = this.context;
    const args = !context
      ? [first, ...rest]
      : typeof first === "object"
        ? [
            first instanceof Error
              ? { context, err: first }
              : Object.assign({ context }, first),
            ...rest,
          ]
        : [{ context }, first, ...rest];
    const logger = requestLoggers.getStore() ?? this.root();
    Reflect.apply(logger[level], logger, args);
  }
}

/**
 * Logs each request with the app's pino-http instance (`request completed`,
 * with `req`, `res` and `responseTime`), under Fastify's id (`req-1`), and
 * gives the lines logged while it's handled its `req`.
 */
export const logRequests = (
  fastify: FastifyInstance,
  log: HttpLogger,
): void => {
  fastify.addHook("onRequest", (request, reply, done) => {
    // What pino-http's `req` reads, as Nest's middleware runner set it
    Object.assign(request.raw, { id: request.id, query: request.query });
    log(request.raw, reply.raw);
    requestLoggers.run(request.raw.log, done);
  });
  // The `res` serializer reads the raw response's headers, which Fastify
  // writes at once with writeHead, where Node keeps no record of them
  fastify.addHook("onSend", (_request, reply, _payload, done) => {
    for (const [name, value] of Object.entries(reply.getHeaders()))
      if (value !== undefined) reply.raw.setHeader(name, value);
    done();
  });
};
