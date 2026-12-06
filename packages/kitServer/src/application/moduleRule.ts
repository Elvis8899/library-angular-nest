import type { BoundRoute } from "../http/bindRoutes.js";
import type { AppModule } from "./appModule.js";
import {
  Container,
  type ContainerBoundaries,
  dependenciesOf,
  type Provider,
  type Token,
  tokenOf,
} from "./container.js";

/** Who the modules' rule treats apart. */
export interface ModuleRuleOptions {
  /** The shared infrastructure's module, by name: `shared` by default. */
  shared?: string;
  /** What every module may take (each port's read side). */
  open?: readonly Token[];
}

const nameOf = (token: Token) => token.name || "an anonymous class";

/** What a provider takes, under the name a refusal gives it: a class's
 * declared dependencies, a factory's tokens, an alias's target. */
const takenBy = (provider: Provider): { taker: string; takes: Token[] } => {
  if (typeof provider === "function")
    return {
      taker: nameOf(provider),
      takes: [...(dependenciesOf(provider) ?? [])],
    };
  if ("useClass" in provider)
    return {
      taker: nameOf(provider.useClass),
      takes: [...(dependenciesOf(provider.useClass) ?? [])],
    };
  if ("useExisting" in provider)
    return { taker: nameOf(provider.provide), takes: [provider.useExisting] };
  if ("inject" in provider)
    return { taker: nameOf(provider.provide), takes: [...provider.inject] };
  return { taker: nameOf(provider.provide), takes: [] };
};

/** A module's route checks that the container builds (check classes). */
const checkClassesOf = (routes: readonly BoundRoute[]): Token[] =>
  routes.flatMap(({ binding }) =>
    (binding.checks ?? []).flatMap((check) =>
      typeof check === "function" ? [check] : [],
    ),
  );

/**
 * The rule that makes a module's `uses` mean something, which
 * `moduleBoundaries` (kit-server/testing) checks in a spec and a container
 * holds while it builds (`serveApi`'s `strictModules`): a module's classes
 * and its routes' check classes take only its own providers, the shared
 * module's, the `open` tokens, the container itself and its uses; the shared
 * module's take only the shared module's and the container. `refusal` says
 * what a class taking a token breaks, naming its module and the token's,
 * and `boundaries` holds a container's providers to it.
 */
export const moduleRule = (
  modules: readonly AppModule[],
  { shared = "shared", open = [] }: ModuleRuleOptions,
) => {
  const tokensOf = (module: AppModule) => module.providers.map(tokenOf);
  const isShared = (module: AppModule) => module.name === shared;
  const sharedTokens = modules.filter(isShared).flatMap(tokensOf);
  // What each module's classes may take, made once per module
  const allowed = new Map<AppModule, Set<Token>>();
  const allowedOf = (module: AppModule): Set<Token> => {
    const known = allowed.get(module);
    if (known) return known;
    const tokens = new Set<Token>(
      isShared(module)
        ? [...sharedTokens, Container]
        : [
            ...tokensOf(module),
            ...sharedTokens,
            ...open,
            ...module.uses,
            // The container gives itself (UseCases finds the use cases in it)
            Container,
          ],
    );
    allowed.set(module, tokens);
    return tokens;
  };
  const ownersOf = (token: Token) =>
    modules.filter((module) => tokensOf(module).includes(token));
  const owners = (token: Token) =>
    ownersOf(token)
      .map(({ name }) => name)
      .join(" and ") || "nobody";

  const refusal = (
    module: AppModule,
    taker: string,
    token: Token,
  ): string | undefined => {
    if (allowedOf(module).has(token)) return undefined;
    const taking = `${taker} (${module.name}) takes ${nameOf(token)}, ${owners(token)}'s`;
    return isShared(module)
      ? `${taking}: move it to a module of its own`
      : `${taking}: list it among ${module.name}'s uses (its defineModule's)`;
  };

  /** What a module's classes and routes take, each under its taker's
   * name. */
  const takenIn = ({ name, providers, routes }: AppModule) => [
    ...providers.map(takenBy),
    { taker: `${name}'s routes`, takes: checkClassesOf(routes) },
  ];

  /** What a module's classes and route checks take that they mayn't. */
  const refusalsIn = (module: AppModule): string[] =>
    takenIn(module).flatMap(({ taker, takes }) =>
      takes.flatMap((token) => refusal(module, taker, token) ?? []),
    );

  /** A container's providers held to the rule: what building a token's
   * provider would take that a module listing it mayn't. */
  const boundaries: ContainerBoundaries = {
    refusalOf: (token, provider) => {
      const { taker, takes } = takenBy(provider);
      return ownersOf(token)
        .flatMap((module) =>
          takes.flatMap((taken) => refusal(module, taker, taken) ?? []),
        )
        .at(0);
    },
  };

  /** The first of the modules' route checks that its module mayn't take. */
  const routeRefusal = (): string | undefined =>
    modules
      .flatMap((module) =>
        checkClassesOf(module.routes).flatMap(
          (check) => refusal(module, `${module.name}'s routes`, check) ?? [],
        ),
      )
      .at(0);

  return {
    isShared,
    ownersOf,
    nameOf,
    takenIn,
    refusalsIn,
    boundaries,
    routeRefusal,
  };
};
