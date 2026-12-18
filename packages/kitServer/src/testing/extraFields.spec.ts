import { contract, oneOf, page, Timestamp } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { extraFields } from "./extraFields.js";

const Author = z.object({ name: z.string() });
const Book = contract(
  z.object({
    id: z.string(),
    addedAt: Timestamp,
    author: Author.nullable(),
    copies: z.array(z.object({ shelf: z.string().optional() })),
  }),
  { id: "ExtraFieldsBook" },
);
const book = {
  id: "b1",
  addedAt: "2026-10-21T12:00:00.000Z",
  author: { name: "Machado" },
  copies: [{ shelf: "A" }, {}],
};

describe("extraFields", () => {
  it("Should find none in what the contract has, whatever is left out", () => {
    expect([
      extraFields(Book, book),
      extraFields(Book, { ...book, author: null }),
      extraFields([Book], [book, book]),
      extraFields(page(Book), { data: [book], count: 1, limit: 20, page: 0 }),
    ]).toEqual([[], [], [], []]);
  });

  it("Should name each field by its path, a list's once", () => {
    expect(
      extraFields(
        [Book],
        [
          { ...book, password: "x" },
          {
            ...book,
            password: "x",
            author: { name: "Machado", cpf: "1" },
            copies: [{ price: 1 }, { price: 2, shelf: "A" }],
          },
        ],
      ),
    ).toEqual(["[].password", "[].author.cpf", "[].copies[].price"]);
    // An inherited name isn't the contract's
    expect(extraFields(Author, { name: "x", toString: 1 })).toEqual([
      "toString",
    ]);
  });

  it("Should read records, tuples and recursive shapes inside", () => {
    const Node = z.object({
      name: z.string(),
      get children() {
        return z.array(Node);
      },
    });
    const Report = z.object({
      byDay: z.record(z.string(), Author),
      span: z.tuple([Author, z.number()], Author),
      pair: z.tuple([Author]),
      tree: z.lazy(() => Node),
    });

    expect(
      extraFields(Report, {
        byDay: { mon: { name: "x", a: 1 }, tue: { name: "y", a: 2 } },
        span: [{ name: "x", b: 1 }, 2, { name: "y", c: 1 }],
        pair: [{ name: "x" }, { d: 1 }],
        tree: {
          name: "root",
          children: [{ name: "leaf", children: [], e: 1 }],
        },
      }),
    ).toEqual(["byDay.*.a", "span[].b", "span[].c", "tree.children[].e"]);
    expect(extraFields(z.record(z.string(), Author), { x: { a: 1 } })).toEqual([
      "*.a",
    ]);
  });

  it("Should hold a union's value to the option that fits it best", () => {
    const Person = z.object({ kind: z.literal("person"), name: z.string() });
    const Company = z.object({ kind: z.literal("company"), cnpj: z.string() });
    const Brief = z.object({ id: z.string() });
    const Full = z.object({ id: z.string(), title: z.string() });
    const full = { id: "b1", title: "Dom Casmurro" };

    expect([
      extraFields(z.discriminatedUnion("kind", [Person, Company]), {
        kind: "company",
        cnpj: "1",
        name: "x",
      }),
      extraFields(oneOf(Brief, Full), full),
      extraFields(oneOf(Full, Brief), { ...full, secret: 1 }),
      extraFields(oneOf(Brief, Full), { title: 1, secret: 1 }),
    ]).toEqual([["name"], [], ["secret"], []]);
  });

  it("Should hold an intersection's field to either side", () => {
    expect(
      extraFields(z.intersection(Author, z.object({ age: z.number() })), {
        name: "x",
        age: 1,
        cpf: "1",
      }),
    ).toEqual(["cpf"]);
  });

  it("Should read what a transform, a codec or a wrapper reads on the wire", () => {
    const Renamed = Author.transform(({ name }) => ({ title: name }));
    const Trimmed = z.preprocess((value) => value, Author);
    const Wrapped = z.object({
      renamed: Renamed,
      trimmed: Trimmed,
      defaulted: Author.default({ name: "x" }),
      prefaulted: Author.prefault({ name: "x" }),
      caught: Author.catch({ name: "x" }),
      frozen: Author.readonly(),
      required: Author.optional().nonoptional(),
    });
    const extra = { name: "x", a: 1 };

    expect(
      extraFields(
        Wrapped,
        Object.fromEntries(
          Object.keys(Wrapped.shape).map((name) => [name, extra]),
        ),
      ),
    ).toEqual(Object.keys(Wrapped.shape).map((name) => `${name}.a`));
  });

  it("Should find nothing extra where the contract takes anything, or the value isn't its shape", () => {
    const Loose = z.object({
      details: z.unknown(),
      input: z.looseObject({ id: z.string() }),
      notes: z.object({}).catchall(Author),
    });

    expect([
      extraFields(Loose, {
        details: { a: 1 },
        input: { id: "x", b: 1 },
        notes: { c: { name: "x", d: 1 } },
      }),
      extraFields(Author, []),
      extraFields([Author], null),
      extraFields(z.tuple([Author]), 1),
      extraFields(z.record(z.string(), Author), "x"),
    ]).toEqual([["notes.c.d"], [], [], [], []]);
  });
});
