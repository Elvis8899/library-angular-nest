import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  contractList,
  contractQuery,
  contractRef,
  contractSchemas,
} from "./openapi.js";
import { contract, contracts } from "./registry.js";

const Author = contract(z.object({ name: z.string() }), {
  id: "Author",
  description: "Who wrote a book",
});
const Book = contract(z.object({ title: z.string(), author: Author }), {
  id: "Book",
});

describe("openapi", () => {
  it("Should keep each named contract in the registry", () => {
    expect(contracts.get(Author)).toEqual({
      id: "Author",
      description: "Who wrote a book",
    });
  });

  it("Should describe each named contract, pointing at the others by name", () => {
    const schemas = contractSchemas();
    expect(schemas).toHaveProperty("Author");
    expect(schemas["Book"]).not.toHaveProperty("$id");
    expect(JSON.stringify(schemas["Book"])).toContain(
      '"$ref":"#/components/schemas/Author"',
    );
  });

  it("Should reference a contract and a list of one", () => {
    expect(contractRef(Book)).toEqual({ $ref: "#/components/schemas/Book" });
    expect(contractList(Author)).toEqual({
      type: "array",
      items: { $ref: "#/components/schemas/Author" },
    });
  });

  it("Should refuse a schema that isn't a named contract", () => {
    expect(() => contractRef(z.string())).toThrow("isn't a named contract");
  });

  it("Should describe each query parameter, required or not", () => {
    const params = contractQuery(
      z.object({
        day: z.iso.date().describe("O dia"),
        page: z.number().optional(),
      }),
    );
    expect(params).toEqual([
      {
        name: "day",
        required: true,
        description: "O dia",
        schema: expect.objectContaining({ type: "string", format: "date" }),
      },
      { name: "page", required: false, schema: { type: "number" } },
    ]);
  });
});
