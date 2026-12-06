import {
  moduleExports,
  undocumentedRoutes,
  unprovidedUseCases,
  unservedRoutes,
} from "@elvis8899/kit-server/testing";
import { apiRouteTables } from "@library/contracts";
import { appModules } from "@src/app.modules";
import { apiPrefix } from "@src/app.setup";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

// The contracts' route tables are what a client calls: each route must
// be one the API serves, at its method and path (the kit's checks)
describe("[e2e] Contract routes", () => {
  const e2e = useE2eApp();

  it("Should serve every route of the contracts' tables, and only those", () => {
    expect(unservedRoutes(appModules, apiRouteTables)).toEqual([]);
  });

  it("Should document every route of the contracts' tables", async () => {
    const response = await e2e.http().get("/swagger/json");
    expect(response.status).toBe(HttpStatus.OK);

    expect(
      undocumentedRoutes(response.body, apiRouteTables, apiPrefix),
    ).toEqual([]);
  });

  // UseCases finds a use case when it first runs it: one no module provides
  // fails here, not on its route's first call
  it("Should provide every command and query", async () => {
    const files = await moduleExports({
      dir: "src/modules",
      pattern: /^\w+\/(commands|queries)\/\w+\.(command|query)\.ts$/,
      // Resolved when it runs, through the alias
      load: (path) => import(/* @vite-ignore */ `@modules/${path}`),
    });

    expect(files.length).toBeGreaterThan(20);
    expect(unprovidedUseCases(e2e.container, files)).toEqual([]);
  });
});
