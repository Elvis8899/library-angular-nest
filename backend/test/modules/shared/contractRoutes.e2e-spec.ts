import { Class, isUseCase, joinModules } from "@elvis8899/kit-server";
import { AnyRoute, apiRouteTables } from "@library/contracts";
import { appModules } from "@src/app.modules";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";
import { readdirSync } from "node:fs";
import { z } from "zod";

// The contracts' route tables are what a client calls: each route must
// be one the API serves, at its method and path
const OpenApiPaths = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
});

const routesOf = (table: Record<string, AnyRoute>): AnyRoute[] =>
  Object.values(table);

const routes = Object.values(apiRouteTables).flatMap(routesOf);

// Every command's and query's class in src/modules
const useCaseClasses = async (): Promise<Class[]> => {
  const files = readdirSync("src/modules", {
    recursive: true,
    encoding: "utf8",
  })
    .filter((path) =>
      /^\w+\/(commands|queries)\/\w+\.(command|query)\.ts$/.test(path),
    )
    .map(
      // Resolved when it runs, through the alias
      (path): Promise<object> =>
        import(/* @vite-ignore */ `@modules/${path.slice(0, -3)}`),
    );
  return (await Promise.all(files))
    .flatMap((exports): unknown[] => Object.values(exports))
    .filter(isUseCase);
};

describe("[e2e] Contract routes", () => {
  const e2e = useE2eApp();

  it("Should serve every route of the contracts' tables, and only those", () => {
    const served = joinModules(appModules).routes.map(({ route }) => route);

    expect(routes.length).toBeGreaterThan(0);
    expect(new Set(served)).toEqual(new Set(routes));
    expect(served).toHaveLength(routes.length);
  });

  it("Should document every route of the contracts' tables", async () => {
    const response = await e2e.http().get("/swagger/json");
    expect(response.status).toBe(HttpStatus.OK);
    const { paths } = OpenApiPaths.parse(response.body);

    for (const { method, path } of routes) {
      const documented = `/v1/${path.replace(/:(\w+)/g, "{$1}")}`;
      expect(paths[documented], `${method} ${path}`).toHaveProperty(
        method.toLowerCase(),
      );
    }
  });

  // UseCases finds a use case when it first runs it: one no module provides
  // fails here, not on its route's first call
  it("Should provide every command and query", async () => {
    const useCases = await useCaseClasses();

    expect(useCases.length).toBeGreaterThan(20);
    const unprovided = useCases.filter((useCase) => {
      try {
        e2e.get(useCase);
        return false;
      } catch {
        return true;
      }
    });
    expect(unprovided.map(({ name }) => name)).toEqual([]);
  });
});
