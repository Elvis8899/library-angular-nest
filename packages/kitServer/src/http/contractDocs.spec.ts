import { contract } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { contractList, contractQuery, contractRef } from "./contractDocs.js";

const Author = contract(z.object({ name: z.string() }), { id: "DocAuthor" });

describe("contractDocs", () => {
  it("Should reference a contract and a list of one", () => {
    expect(contractRef(Author)).toEqual({
      $ref: "#/components/schemas/DocAuthor",
    });
    expect(contractList(Author)).toEqual({
      type: "array",
      items: { $ref: "#/components/schemas/DocAuthor" },
    });
  });

  it("Should reference the contract a route lets be left out", () => {
    const author = { $ref: "#/components/schemas/DocAuthor" };
    expect(contractRef(Author.optional())).toEqual(author);
    expect(contractRef(Author.prefault({ name: "" }))).toEqual(author);
    expect(contractRef(Author.default({ name: "" }).optional())).toEqual(
      author,
    );
    // Named itself, its own name
    const MaybeAuthor = contract(Author.optional(), { id: "DocMaybeAuthor" });
    expect(contractRef(MaybeAuthor)).toEqual({
      $ref: "#/components/schemas/DocMaybeAuthor",
    });
  });

  it("Should refuse a schema that isn't a named contract", () => {
    expect(() => contractRef(z.string())).toThrow("isn't a named contract");
    expect(() => contractRef(z.string().optional())).toThrow(
      "isn't a named contract",
    );
  });

  it("Should describe each query parameter, required or not", () => {
    expect(
      contractQuery(
        z.object({
          day: z.iso.date().describe("O dia"),
          page: z.number().optional(),
        }),
      ),
    ).toEqual([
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
