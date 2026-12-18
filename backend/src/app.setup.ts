import { Api, AppModule, Container, serveApi } from "@elvis8899/kit-server";
import { keepRequester } from "@elvis8899/kit-server/audit";
import { Metrics, observeRequests } from "@elvis8899/kit-server/metrics";
import { AccessTokenCheck } from "@elvis8899/kit-server/sessions";
import { rolesCheck } from "@modules/auth/checks/roles.check";
import { SocketGateway } from "@modules/liveUpdates/socket.gateway";
import { appLog } from "@shared/logger/appLog";
import { envConfig } from "@shared/utils/config/environment.config";
import { healthCheckDocument, registerHealthCheck } from "@src/app.healthCheck";
import { appInfo } from "@src/app.info";
import { appModules } from "@src/app.modules";

// Shared by main.ts and the e2e tests, so the tests run the app with the
// same setup as production

/** What every route's path starts with. */
export const apiPrefix = "/v1/";

export interface AppOptions {
  /** The modules it's made of: appModules. */
  modules?: readonly AppModule[];
  /**
   * Client IPs (used for rate limiting) come from X-Forwarded-For only when
   * the request arrives from a trusted proxy (TRUST_PROXY)
   */
  trustProxy?: boolean | string[];
  /** Replaces providers before any is built: the e2e specs' stand-ins. */
  override?: (container: Container) => void;
}

/** The API: Fastify serving the routes and the sockets, over the container
 * that provides what they run. */
export type App = Api;

/**
 * Builds the app (`serveApi`) with its choices: its modules, the routes at
 * `/v1/` behind the token and then the binding's roles, who asks kept for
 * the audit once they passed, every answered request in the metrics, the
 * health check, and the sockets on the same server.
 */
export const createApp = ({
  modules = appModules,
  trustProxy = envConfig.trustProxy,
  override,
}: AppOptions): Promise<App> =>
  serveApi({
    modules,
    override,
    // Each module's classes take only what it provides, the shared module's
    // and its uses: startup fails otherwise (moduleBoundaries' rule)
    strictModules: true,
    trustProxy,
    prefix: apiPrefix,
    checks: (container) => [container.get(AccessTokenCheck), rolesCheck],
    onChecked: ({ user }) => {
      keepRequester(user);
    },
    requestLog: appLog.requestLog,
    info: appInfo,
    extraPaths: healthCheckDocument,
    setup: (fastify, container) => {
      observeRequests(fastify, container.get(Metrics));
      registerHealthCheck(fastify);
    },
    attach: (server, container) => {
      const sockets = container.get(SocketGateway);
      sockets.attach(server);
      return sockets;
    },
  });
