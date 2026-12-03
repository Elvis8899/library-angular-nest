import type {
  RouteAnswer,
  RouteCall,
  RouteErrorCode,
  RouteRequest,
} from "@elvis8899/kit-routes";
import { describe, expect, expectTypeOf, it } from "vitest";
import { type ApiRoutes, apiRouteTables } from "./apiRoutes.js";
import type { Created } from "./common.js";

describe("apiRouteTables", () => {
  it("Should declare each route once, by method and path", () => {
    const routes = Object.values(apiRouteTables).flatMap((table) =>
      Object.values(table).map(({ method, path }) => `${method} ${path}`),
    );

    expect(new Set(routes).size).toBe(routes.length);
    expect(routes).toContain("POST login");
    expect(routes).toContain("GET bookInfos/:id/cover");
  });

  it("Should type each route's call and answer", () => {
    type Create = ApiRoutes["POST bookInfos"];
    expectTypeOf<RouteRequest<Create>>().toEqualTypeOf<{
      body: { name: string; price: number };
    }>();
    expectTypeOf<RouteAnswer<Create>>().toEqualTypeOf<Created>();

    type Update = ApiRoutes["PUT users/:id"];
    expectTypeOf<RouteErrorCode<Update>>().toEqualTypeOf<
      "user.notFound" | "user.cpfTaken" | "user.emailTaken"
    >();
    expectTypeOf<RouteCall<ApiRoutes["GET users"]>>().toEqualTypeOf<{
      query: { page?: string; limit?: string };
    }>();
  });
});
