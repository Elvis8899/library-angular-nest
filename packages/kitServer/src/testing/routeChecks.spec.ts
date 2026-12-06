import { route } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import type { RouteCheck } from "../http/bindRoutes.js";
import { forbidden, unauthorized } from "../http/httpError.js";
import { boundRoute, checkedRequest, passes } from "./routeChecks.js";

describe("boundRoute", () => {
  it("Should bind a probe route, which runs no use case", () => {
    const bound = boundRoute();

    expect(bound).toMatchObject({
      name: "probe",
      route: { method: "GET", path: "probe" },
      binding: { summary: "Probe" },
    });
    const run = bound.binding.run;
    expect(() =>
      "choose" in run
        ? run.choose(Object.create(null) as never, checkedRequest({}))
        : undefined,
    ).toThrow("A check's spec runs no use case");
  });

  it("Should take the binding's fields and the route given", () => {
    const bound = boundRoute(
      { summary: "Sonda", public: true },
      route.put("things/:id", {}),
    );

    expect(bound.binding).toMatchObject({ summary: "Sonda", public: true });
    expect(bound.route.path).toBe("things/:id");
  });
});

describe("checkedRequest", () => {
  it("Should hold no parameters or headers but those given", () => {
    expect(checkedRequest({})).toEqual({ params: {}, headers: {} });
    expect(
      checkedRequest({ user: { sub: "u1" }, headers: { a: "b" } }),
    ).toEqual({ params: {}, headers: { a: "b" }, user: { sub: "u1" } });
  });
});

describe("passes", () => {
  const checkOf = (refuse?: () => Error): RouteCheck => ({
    check: () => {
      if (refuse) throw refuse();
    },
  });

  it("Should tell whether the check lets the request through", async () => {
    expect(await passes(checkOf(), checkedRequest({}))).toBe(true);
    expect(await passes(checkOf(forbidden), checkedRequest({}))).toBe(false);
  });

  it("Should throw any other refusal", async () => {
    await expect(
      passes(checkOf(unauthorized), checkedRequest({}), boundRoute()),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      passes(
        checkOf(() => new Error("x")),
        checkedRequest({}),
      ),
    ).rejects.toThrow("x");
  });
});
