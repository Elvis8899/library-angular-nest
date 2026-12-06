import type { AppModule } from "../application/appModule.js";
import {
  Container,
  dependenciesOf,
  type Provider,
  type Token,
  tokenOf,
} from "../application/container.js";
import type { BoundRoute } from "../http/bindRoutes.js";

const nameOf = (token: Token) => token.name || "an anonymous class";

// What a provider takes, under the name its problem gives: a class's
// declared dependencies, a factory's tokens, an alias's target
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

// A binding's checks that the container builds (a check class)
const checkClassesOf = (routes: readonly BoundRoute[]): Token[] =>
  routes.flatMap(({ binding }) =>
    (binding.checks ?? []).flatMap((check) =>
      typeof check === "function" ? [check] : [],
    ),
  );

// What a module's classes and routes take, each under its taker's name
const takenIn = ({ name, providers, routes }: AppModule) => [
  ...providers.map(takenBy),
  { taker: `${name}'s routes`, takes: checkClassesOf(routes) },
];

/**
 * One container holds every module's providers, so any class could take
 * any of them: each module lists what it takes of other modules' among its
 * `uses` (`defineModule`), and this holds it to them. A module's classes
 * (and its routes' check classes) take only its own providers, the shared
 * module's (named `shared`), the `open` tokens (what every module may read,
 * such as each port's read side), the container itself and its uses; the
 * shared module takes nothing of the others' and uses nothing; every use
 * is another module's provider that one of the module's classes takes; and
 * each module has a name of its own. The problems, none when every module
 * keeps to its uses:
 *
 *   it("Should keep every module to its uses", () => {
 *     expect(moduleBoundaries(appModules)).toEqual([]);
 *   });
 */
export const moduleBoundaries = (
  modules: readonly AppModule[],
  {
    shared = "shared",
    open = [],
  }: {
    /** The shared infrastructure's module, by name. */
    shared?: string;
    /** What every module may take. */
    open?: readonly Token[];
  } = {},
): string[] => {
  const tokensOf = (module: AppModule) => module.providers.map(tokenOf);
  const ownersOf = (token: Token) =>
    modules
      .filter((module) => tokensOf(module).includes(token))
      .map(({ name }) => name);
  const owners = (token: Token) => ownersOf(token).join(" and ") || "nobody";
  const sharedModules = modules.filter(({ name }) => name === shared);
  const sharedTokens = sharedModules.flatMap(tokensOf);
  const names = modules.map(({ name }) => name);

  const repeated = [
    ...new Set(names.filter((name, index) => names.indexOf(name) !== index)),
  ].map(
    (name) =>
      `${String(names.filter((each) => each === name).length)} modules are named ${name}`,
  );

  const undeclared = modules
    .filter(({ name }) => name !== shared)
    .flatMap((module) => {
      const allowed = new Set<Token>([
        ...tokensOf(module),
        ...sharedTokens,
        ...open,
        ...module.uses,
        // The container gives itself (UseCases finds the use cases in it)
        Container,
      ]);
      return takenIn(module).flatMap(({ taker, takes }) =>
        takes
          .filter((token) => !allowed.has(token))
          .map(
            (token) =>
              `${taker} (${module.name}) takes ${nameOf(token)}, ${owners(token)}'s: list it among ${module.name}'s uses (its defineModule's)`,
          ),
      );
    });

  const outside = sharedModules.flatMap((module) => {
    const own = new Set<Token>([...sharedTokens, Container]);
    return [
      ...module.uses.map((token) => `${shared} uses ${nameOf(token)}`),
      ...takenIn(module).flatMap(({ taker, takes }) =>
        takes
          .filter((token) => !own.has(token))
          .map(
            (token) =>
              `${taker} (${shared}) takes ${nameOf(token)}, ${owners(token)}'s: move it to a module of its own`,
          ),
      ),
    ];
  });

  const wrongUses = modules
    .filter(({ name }) => name !== shared)
    .flatMap((module) => {
      const taken = new Set(takenIn(module).flatMap(({ takes }) => takes));
      return module.uses.flatMap((token) => {
        if (!ownersOf(token).some((owner) => owner !== module.name))
          return [
            `${module.name} uses ${nameOf(token)}, which no other module provides`,
          ];
        return taken.has(token)
          ? []
          : [
              `${module.name} uses ${nameOf(token)}, which none of its classes takes`,
            ];
      });
    });

  return [...repeated, ...undeclared, ...outside, ...wrongUses];
};
