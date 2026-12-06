import type { Subscription } from "../events/subscriptions.js";
import type { BoundRoute } from "../http/bindRoutes.js";
import type { Provider, Token } from "./container.js";

/**
 * A module of the app, as one value: what it provides to the one container
 * every module shares, what it takes of other modules' providers (its
 * `uses`, which `moduleBoundaries` in `@elvis8899/kit-server/testing` holds
 * its classes to in a spec, and `serveApi`'s `strictModules` as the
 * container builds them),
 * the routes it serves (its `bindRoutes` table) and who hears the events
 * (`onDomainEvent`). The app lists every one for `serveApi`.
 */
export interface AppModule {
  /** Its name, unique among the app's modules, which the boundaries'
   * problems name. */
  readonly name: string;
  readonly providers: readonly Provider[];
  readonly uses: readonly Token[];
  readonly routes: readonly BoundRoute[];
  readonly subscriptions: readonly Subscription[];
}

/**
 * A module's parts in one value, in its `<module>.module.ts`:
 *
 *   export const machineModule = defineModule({
 *     name: "machine",
 *     providers: [...reads, ...commands, ...queries, ...repositories],
 *     uses: [PurchasingAccess],
 *     routes: machineBindings,
 *   });
 */
export const defineModule = ({
  name,
  providers,
  uses = [],
  routes = [],
  subscriptions = [],
}: {
  name: string;
  providers: readonly Provider[];
  uses?: readonly Token[];
  routes?: readonly BoundRoute[];
  subscriptions?: readonly Subscription[];
}): AppModule => ({ name, providers, uses, routes, subscriptions });

/** The modules' providers, routes and subscriptions, each joined. */
export const joinModules = (modules: readonly AppModule[]) => ({
  providers: modules.flatMap(({ providers }) => providers),
  routes: modules.flatMap(({ routes }) => routes),
  subscriptions: modules.flatMap(({ subscriptions }) => subscriptions),
});
