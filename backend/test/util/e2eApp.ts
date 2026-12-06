import {
  Container,
  FPF,
  RouteCheck,
  UseCaseObserver,
} from "@elvis8899/kit-server";
import { AccessTokenCheck } from "@elvis8899/kit-server/sessions";
import { typedGet, TypedGet } from "@elvis8899/kit-server/testing";
import { PrismaService } from "@shared/prisma/prisma.service";
import { App, createApp } from "@src/app.setup";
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

export interface E2eApp {
  app: App;
  container: Container;
  prisma: PrismaService;
  /** A provider, typed from its class token: e2e.get(UserRepository) */
  get: TypedGet;
  /** A supertest request against the app: e2e.http().get("/v1/users") */
  http: () => ReturnType<typeof request>;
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
  return {
    app,
    container: app.container,
    prisma: app.container.get(PrismaService),
    get: typedGet(app.container),
    http: () => request(app.server),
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
