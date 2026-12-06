import { contractSchemas } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import "./user/schemas.js";

// The kit's registry holds the app's contracts: one copy of it is loaded
describe("openapi", () => {
  it("Should describe each named contract, pointing at the others by name", () => {
    const schemas = contractSchemas();
    expect(schemas).toHaveProperty("UserResponse");
    expect(schemas["UserResponse"]).not.toHaveProperty("$id");
    expect(JSON.stringify(schemas["UserPage"])).toContain(
      '"$ref":"#/components/schemas/UserResponse"',
    );
  });
});
