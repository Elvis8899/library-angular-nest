import { describe, expect, it } from "vitest";
import * as kit from "./index.js";

describe("kit-routes", () => {
  it("Should export the routes, the contracts' registry and the query helpers", () => {
    expect(Object.keys(kit).sort()).toEqual([
      "PageQuery",
      "Timestamp",
      "contract",
      "contractList",
      "contractQuery",
      "contractRef",
      "contractSchemas",
      "contracts",
      "editFingerprint",
      "editQuery",
      "oneOf",
      "optionalParam",
      "page",
      "route",
    ]);
  });
});
