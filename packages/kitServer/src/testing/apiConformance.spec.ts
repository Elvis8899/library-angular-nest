import { type AnyRoute, contract, route } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineModule } from "../application/appModule.js";
import { RTE } from "../application/monads.js";
import { Command, Query } from "../application/useCase.js";
import { bind, type BoundRoute } from "../http/bindRoutes.js";
import { useCaseContainer } from "../specHelpers.js";
import {
  undocumentedRoutes,
  unprovidedUseCases,
  unservedRoutes,
} from "./apiConformance.js";

const Ok = contract(z.object({ ok: z.boolean() }), { id: "ConformanceOk" });

class OkQuery extends Query()<{ ok: boolean }> {
  protected pipeline() {
    return RTE.right({ ok: true });
  }
}

class Touch extends Command(z.object({ id: z.string() })) {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

const tables = {
  ok: {
    get: route.get("ok", { answers: Ok }),
    touch: route.put("things/:id", {}),
  },
};
const stray = route.get("stray", { answers: Ok });

// A module serving these routes, each running the query
const served = (routes: Record<string, AnyRoute>) =>
  defineModule({
    name: "ok",
    providers: [OkQuery],
    routes: Object.entries(routes).map(([name, route]): BoundRoute => ({
      name,
      tag: "Ok",
      route,
      binding: { summary: name, run: bind(OkQuery) },
    })),
  });

describe("unservedRoutes", () => {
  it("Should find nothing when the modules serve the tables exactly", () => {
    expect(unservedRoutes([served(tables.ok)], tables)).toEqual([]);
  });

  it("Should name a route no module serves, one served twice, and one no table holds", () => {
    expect(
      unservedRoutes(
        [
          served({ get: tables.ok.get, stray }),
          served({ again: tables.ok.get }),
        ],
        tables,
      ),
    ).toEqual([
      "GET ok is served 2 times",
      "PUT things/:id is served by no module",
      "stray (GET stray) is served, but no contract table holds it",
    ]);
  });

  it("Should refuse tables without a route", () => {
    expect(unservedRoutes([], { none: {} })).toEqual([
      "The contracts' tables hold no route",
    ]);
  });
});

describe("undocumentedRoutes", () => {
  it("Should find each route at its path under the prefix, with its method", () => {
    const document = {
      paths: { "/v1/ok": { get: {} }, "/v1/things/{id}": { put: {} } },
    };

    expect(undocumentedRoutes(document, tables, "/v1/")).toEqual([]);
  });

  it("Should name the routes the document leaves out", () => {
    const document = {
      paths: { "/v1/ok": { post: {} }, "/v1/things/{id}": 1 },
    };

    expect(undocumentedRoutes(document, tables, "/v1/")).toEqual([
      "GET ok",
      "PUT things/:id",
    ]);
    expect(undocumentedRoutes({}, tables, "/v1/")).toHaveLength(2);
    expect(undocumentedRoutes(undefined, tables, "/v1/")).toHaveLength(2);
  });
});

describe("unprovidedUseCases", () => {
  const files = [
    { path: "ok/queries/ok.query.ts", exports: { OkQuery, other: 1 } },
    { path: "ok/commands/touch.command.ts", exports: { Touch } },
  ];

  it("Should find nothing when the container builds every use case", () => {
    expect(
      unprovidedUseCases(useCaseContainer([OkQuery, Touch]), files),
    ).toEqual([]);
  });

  it("Should name the use cases it can't build", () => {
    expect(unprovidedUseCases(useCaseContainer([OkQuery]), files)).toEqual([
      "Touch",
    ]);
  });

  it("Should refuse files exporting no use case", () => {
    expect(
      unprovidedUseCases(useCaseContainer([]), [{ path: "x.ts", exports: {} }]),
    ).toEqual(["The files export no use case"]);
  });
});
