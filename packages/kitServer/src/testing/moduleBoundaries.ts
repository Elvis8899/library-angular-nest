import type { AppModule } from "../application/appModule.js";
import {
  moduleRule,
  type ModuleRuleOptions,
} from "../application/moduleRule.js";

/**
 * One container holds every module's providers, so any class could take
 * any of them: each module lists what it takes of other modules' among its
 * `uses` (`defineModule`), and this holds it to them. A module's classes
 * (and its routes' check classes) take only its own providers, the shared
 * module's (named `shared`), the `open` tokens (what every module may read,
 * such as each port's read side), the container itself and its uses; the
 * shared module takes nothing of the others' and uses nothing; every use
 * is another module's provider that one of the module's classes takes; and
 * each module has a name of its own. The first rule is the one `serveApi`'s
 * `strictModules` holds the container to while it builds (`moduleRule`);
 * the others are about the declarations, which only this checks. The
 * problems, none when every module keeps to its uses:
 *
 *   it("Should keep every module to its uses", () => {
 *     expect(moduleBoundaries(appModules)).toEqual([]);
 *   });
 */
export const moduleBoundaries = (
  modules: readonly AppModule[],
  options: ModuleRuleOptions = {},
): string[] => {
  const { shared = "shared" } = options;
  const { isShared, ownersOf, nameOf, takenIn, refusalsIn } = moduleRule(
    modules,
    options,
  );
  const names = modules.map(({ name }) => name);

  const repeated = [
    ...new Set(names.filter((name, index) => names.indexOf(name) !== index)),
  ].map(
    (name) =>
      `${String(names.filter((each) => each === name).length)} modules are named ${name}`,
  );

  const undeclared = modules
    .filter((module) => !isShared(module))
    .flatMap(refusalsIn);

  const outside = modules
    .filter(isShared)
    .flatMap((module) => [
      ...module.uses.map((token) => `${shared} uses ${nameOf(token)}`),
      ...refusalsIn(module),
    ]);

  const wrongUses = modules
    .filter((module) => !isShared(module))
    .flatMap((module) => {
      const taken = new Set(takenIn(module).flatMap(({ takes }) => takes));
      return module.uses.flatMap((token) => {
        if (!ownersOf(token).some((owner) => owner.name !== module.name))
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
