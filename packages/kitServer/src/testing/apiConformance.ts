import type { AnyRoute } from "@elvis8899/kit-routes";
import { type AppModule, joinModules } from "../application/appModule.js";
import type { Container } from "../application/container.js";
import { isUseCase } from "../application/useCases.js";
import { servedPath } from "../http/registerRoutes.js";
import type { ModuleExports } from "./moduleExports.js";

/** The contracts' route tables, by domain: the app's `apiRouteTables`. */
export type RouteTables = Readonly<
  Record<string, Readonly<Record<string, AnyRoute>>>
>;

const routesOf = (tables: RouteTables): AnyRoute[] =>
  Object.values(tables).flatMap((table) => Object.values(table));

const nameOf = ({ method, path }: AnyRoute) => `${method} ${path}`;

/**
 * The contracts' tables are what a client calls: each route must be one a
 * module serves, once, and a module serves only theirs. The problems, none
 * when the modules serve the tables exactly.
 */
export const unservedRoutes = (
  modules: readonly AppModule[],
  tables: RouteTables,
): string[] => {
  const routes = routesOf(tables);
  const served = joinModules(modules).routes;
  const times = (route: AnyRoute) =>
    served.filter((bound) => bound.route === route).length;
  return [
    ...(routes.length === 0 ? ["The contracts' tables hold no route"] : []),
    ...routes.flatMap((route) => {
      const count = times(route);
      return count === 1
        ? []
        : [
            count === 0
              ? `${nameOf(route)} is served by no module`
              : `${nameOf(route)} is served ${String(count)} times`,
          ];
    }),
    ...served
      .filter(({ route }) => !routes.includes(route))
      .map(
        ({ name, route }) =>
          `${name} (${nameOf(route)}) is served, but no contract table holds it`,
      ),
  ];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Each route of the tables must be in the API's OpenAPI document (its
 * JSON, `GET /swagger/json`), at its path under `prefix` and its method.
 * The routes it leaves out.
 */
export const undocumentedRoutes = (
  document: unknown,
  tables: RouteTables,
  prefix: string,
): string[] => {
  const paths =
    isRecord(document) && isRecord(document.paths) ? document.paths : {};
  return routesOf(tables)
    .filter(({ method, path }) => {
      const operations =
        paths[servedPath(prefix, path).replace(/:(\w+)/g, "{$1}")];
      return !isRecord(operations) || !(method.toLowerCase() in operations);
    })
    .map(nameOf);
};

/**
 * `UseCases` finds a use case when it first runs it, so one no module
 * provides would fail only on its route's first call: each command and
 * query class the files export (`moduleExports`) must be one the container
 * builds. The ones it can't, by name, with a problem of its own when the
 * files export none.
 */
export const unprovidedUseCases = (
  container: Container,
  files: readonly ModuleExports[],
): string[] => {
  const useCases = files
    .flatMap(({ exports }) => Object.values(exports))
    .filter(isUseCase);
  if (useCases.length === 0) return ["The files export no use case"];
  return useCases
    .filter((useCase) => {
      try {
        container.get(useCase);
        return false;
      } catch {
        return true;
      }
    })
    .map(({ name }) => name);
};
