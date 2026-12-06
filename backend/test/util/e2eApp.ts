import {
  Container,
  FPF,
  RouteCheck,
  UseCaseObserver,
} from "@elvis8899/kit-server";
import { AccessTokenCheck } from "@elvis8899/kit-server/sessions";
import {
  e2eClient,
  E2eClient,
  typedGet,
  TypedGet,
} from "@elvis8899/kit-server/testing";
import { ApiRoutes, apiRouteTables } from "@library/contracts";
import { PrismaService } from "@shared/prisma/prisma.service";
import { apiPrefix, App, createApp } from "@src/app.setup";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { resetDatabase } from "@test/util/resetDatabase";
import { appRunChecks } from "@test/util/runChecks";
import request from "supertest";

export interface E2eOptions {
  /** Replaces AccessTokenCheck, usually a MockAuthCheckBuilder. Without
   * it, requests need a real token. */
  authCheck?: RouteCheck | MockAuthCheckBuilder;
  trustProxy?: boolean | string[];
  /** Empties the database and resets the MockAuthCheckBuilder before each
   * test, before the spec's own hooks, as most specs need. */
  resetEachTest?: boolean;
}

export interface E2eApp extends E2eClient<ApiRoutes> {
  app: App;
  container: Container;
  prisma: PrismaService;
  /** A provider, typed from its class token: e2e.get(UserRepository) */
  get: TypedGet;
  /** A supertest request against the app, for what the typed calls
   * can't send (a body its route's contract refuses) or read (a raw body,
   * a path outside the contracts): e2e.http().get("/check/status") */
  http: () => ReturnType<typeof request>;
  // From the kit's e2eClient: `api`, each route called as the frontend's
  // ApiService calls it, its answer read with its contract
  // (`e2e.api.put("users/:id", { params: { id }, body })`), and `refusal`,
  // the same calls expecting a refusal (`{ status, code?, details? }`)
}

/** Builds the full app as main.ts does (its logger silent at the specs'
 * level), with the specs' run checks and the auth check given. */
export const buildE2eApp = async (options: E2eOptions): Promise<E2eApp> => {
  const app = await createApp({
    trustProxy: options.trustProxy,
    override: (container) => {
      container.override(UseCaseObserver, appRunChecks);
      if (options.authCheck)
        container.override(
          AccessTokenCheck,
          FPF.unsafeCoerce(options.authCheck),
        );
    },
  });
  const http = () => request(app.server);
  return {
    app,
    container: app.container,
    prisma: app.container.get(PrismaService),
    get: typedGet(app.container),
    http,
    ...e2eClient(apiRouteTables, http, { prefix: apiPrefix }),
  };
};

/** Closes the app: its sockets, server and database connections. */
export const closeE2eApp = async ({ app }: E2eApp): Promise<void> => {
  await app.close();
};

/**
 * Builds the app before the suite's tests, on an empty database, and closes
 * it after them. Call it once at the top of a spec, before its own hooks,
 * which can then use it: `const e2e = useE2eApp({ authCheck, resetEachTest:
 * true })`.
 */
export const useE2eApp = (options: E2eOptions = {}): E2eApp => {
  // Filled in by beforeAll, before any test or later hook reads it
  const e2e: E2eApp = FPF.unsafeCoerce({});
  beforeAll(async () => {
    Object.assign(e2e, await buildE2eApp(options));
    await resetDatabase(e2e.prisma);
  });
  if (options.resetEachTest)
    beforeEach(async () => {
      await resetDatabase(e2e.prisma);
      if (options.authCheck instanceof MockAuthCheckBuilder)
        options.authCheck.reset();
    });
  afterAll(async () => {
    await closeE2eApp(e2e);
  });
  return e2e;
};
