import helmet from "@fastify/helmet";
import fastifyMultipart from "@fastify/multipart";
import fastifyRateLimit from "@fastify/rate-limit";
import fastifyRequestContext from "@fastify/request-context";
import fastifySwagger, { type StaticDocumentSpec } from "@fastify/swagger";
import fastifySwaggerUi from "@fastify/swagger-ui";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { Server } from "node:http";
import type { HttpLogger } from "pino-http";
import { type AppModule, joinModules } from "../application/appModule.js";
import { Container } from "../application/container.js";
import {
  moduleRule,
  type ModuleRuleOptions,
} from "../application/moduleRule.js";
import { FPF } from "../application/monads.js";
import { UseCases } from "../application/useCases.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import { subscribeAll } from "../events/subscriptions.js";
import { Logger, logRequests } from "../logger/logger.js";
import type { RouteCheck } from "./bindRoutes.js";
import { answerError } from "./errorAnswers.js";
import { tooManyRequests } from "./httpError.js";
import {
  type ApiInfo,
  type ExtraPaths,
  openApiDocument,
} from "./openApiDocument.js";
import { registerRoutes } from "./registerRoutes.js";

/** What shares the HTTP server beside the routes (the sockets), closed
 * before it. */
export interface Attached {
  close: () => Promise<void>;
}

/** How the API is served: its modules and what the app chooses. */
export interface ApiOptions {
  /** The modules it's made of: their providers in one container, their
   * routes served, their subscriptions subscribed. */
  modules: readonly AppModule[];
  /** Replaces providers before any is built: the e2e specs' stand-ins. */
  override?: (container: Container) => void;
  /** Holds each module to its `uses` as the container builds: a module's
   * provider (or route check) taking a token its module neither provides
   * nor uses, nor is the shared module's or `open`, stops the API from
   * starting, naming the module and the token (`moduleBoundaries`' rule,
   * kit-server/testing). `true`, or the rule's options (`shared`, the
   * shared module's name; `open`, what every module may take); off by
   * default. The overrides' stand-ins aren't held to it. */
  strictModules?: boolean | ModuleRuleOptions;
  /** Client IPs come from X-Forwarded-For only when the request arrives
   * from a trusted proxy. */
  trustProxy?: boolean | string[];
  /** What every route's path starts with: `/v1/`. */
  prefix: string;
  /** The checks every route but a public one passes first, in order. */
  checks: (container: Container) => readonly RouteCheck[];
  /** Runs once a request passed its route's checks, before its use case. */
  onChecked?: (request: FastifyRequest) => void;
  /** The pino-http instance each request is logged with. */
  requestLog: HttpLogger;
  /** More names of headers, query parameters and path parameters whose
   * values the request log hides. Those named as credentials are hidden
   * already (`Authorization`, `Cookie`, `X-Api-Key`, `accessToken`,
   * `:token`), and nothing shows them. */
  secretNames?: readonly string[];
  /** The app's pages whose address holds a secret, as its router writes
   * them (`/invites/:token`): the request log hides every parameter of
   * theirs in `Referer`, however short. Elsewhere only the long ones are
   * hidden. */
  secretPages?: readonly string[];
  /** What Swagger says of the API. */
  info: ApiInfo;
  /** The languages a domain error's text is written in, as the app names
   * them in kit-routes' `ErrorLocales` (its error bodies' `messages`);
   * none by default. */
  locales?: readonly string[];
  /** Where Swagger UI is served (its document at `<path>/json` and
   * `<path>/yaml`): `/swagger` by default. */
  swaggerPath?: string;
  /** What the app serves beside the routes, documented in Swagger. */
  extraPaths?: ExtraPaths;
  /** The app's own hooks and routes, before the routes are registered
   * (the metrics, the health check). */
  setup?: (fastify: FastifyInstance, container: Container) => void;
  /** What shares the HTTP server (the sockets), attached once everything
   * else is registered. */
  attach?: (server: Server, container: Container) => Attached;
}

/** The API: Fastify serving the routes, over the container that provides
 * what they run. */
export interface Api {
  fastify: FastifyInstance;
  container: Container;
  /** The HTTP server, which what's attached shares. */
  server: Server;
  listen: (port: number, host: string) => Promise<void>;
  /** Closes what's attached, then the server (waiting for the requests
   * it's answering), then the providers (the database's connections). */
  close: () => Promise<void>;
}

// What NestJS answers to a request no route matches, which the apps'
// clients were written for
const notFound = (method: string, url: string) => ({
  message: `Cannot ${method} ${url}`,
  error: "Not Found",
  statusCode: 404,
});

/**
 * Swagger: the document written from the routes (`openApiDocument`), only
 * shown, never used to validate or serialize, at `/swagger/` (or the app's
 * path), as JSON at `/swagger/json` and as YAML at `/swagger/yaml`.
 */
const serveSwagger = async (
  fastify: FastifyInstance,
  document: ReturnType<typeof openApiDocument>,
  routePrefix: string,
): Promise<void> => {
  await fastify.register(fastifySwagger, {
    mode: "static",
    specification: {
      // JSON Schema and OpenAPI's document describe the same JSON
      document: FPF.unsafeCoerce<
        typeof document,
        StaticDocumentSpec["document"]
      >(document),
    },
  });
  await fastify.register(fastifySwaggerUi, { routePrefix });
};

/**
 * Builds the API: the container with every module's provider (its
 * connections opened), then Fastify with the request logs, the error and
 * not-found handlers, the app's setup, the modules' subscriptions, the
 * routes (`registerRoutes`, behind the given checks), the plugins
 * (rate limits, the request context, helmet, uploads) and Swagger, then
 * what's attached, ready to listen. Its document is written before
 * anything is served, so a route listing an error code no domain error
 * declares stops it.
 */
export const serveApi = async ({
  modules,
  override,
  strictModules = false,
  trustProxy,
  prefix,
  checks,
  onChecked,
  requestLog,
  secretNames,
  secretPages,
  info,
  locales,
  swaggerPath = "/swagger",
  extraPaths,
  setup,
  attach,
}: ApiOptions): Promise<Api> => {
  const { providers, routes, subscriptions } = joinModules(modules);
  const document = openApiDocument(routes, {
    info,
    prefix,
    extraPaths,
    locales,
  });
  const rule =
    strictModules === false
      ? undefined
      : moduleRule(modules, strictModules === true ? {} : strictModules);
  const refusedCheck = rule?.routeRefusal();
  if (refusedCheck) throw new Error(refusedCheck);
  const container = new Container(providers, {
    boundaries: rule?.boundaries,
  });
  override?.(container);
  await container.init();

  const fastify = Fastify({ trustProxy });
  // First, so whatever the request runs logs with it
  logRequests(fastify, requestLog, secretNames, secretPages);
  // NestJS's name for what it logs unanswered
  const logger = container.get(Logger).withContext("ExceptionsHandler");
  fastify.setErrorHandler(
    answerError((error) => {
      logger.error(error);
    }),
  );
  fastify.setNotFoundHandler((request, reply) =>
    reply.status(404).send(notFound(request.method, request.url)),
  );
  setup?.(fastify, container);
  subscribeAll(
    container.get(DomainEventPublisher),
    (token) => container.get(token),
    subscriptions,
  );

  // Before the routes, which it sees added (a route's own limit). A limit
  // without its own answer answers a 429 (`tooManyRequests`)
  await fastify.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder: (_request, { after }) =>
      tooManyRequests(`Rate limit exceeded, retry in ${after}`),
  });
  const useCases = container.get(UseCases);
  registerRoutes(fastify, routes, {
    prefix,
    execute: (run) => useCases.execute(run),
    checks: checks(container),
    resolve: (check) => container.get(check),
    onChecked,
  });

  await fastify.register(fastifyRequestContext);
  await fastify.register(helmet, {
    contentSecurityPolicy: false,
  });
  // File uploads; each route reads its file with its own limits (readUpload)
  await fastify.register(fastifyMultipart);
  // Last: Swagger UI's routes are a plugin of their own, which takes the
  // hooks registered before it (helmet's)
  await serveSwagger(fastify, document, swaggerPath);

  const attached = attach?.(fastify.server, container);
  await fastify.ready();

  return {
    fastify,
    container,
    server: fastify.server,
    listen: async (port, host) => {
      await fastify.listen({ port, host });
    },
    close: async () => {
      await attached?.close();
      await fastify.close();
      await container.close();
    },
  };
};
