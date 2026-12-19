import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  editQuery,
  optionalParam,
  page,
  PageQuery,
  Timestamp,
  type Page,
  type QueryParams,
  type QueryString,
  type Sent,
} from "./common.js";

describe("common", () => {
  it("Should read a moment from its ISO string and write it back", () => {
    const text = "2026-10-21T12:00:00.000Z";
    const moment = Timestamp.decode(text);
    expect(moment).toEqual(new Date(text));
    expect(Timestamp.encode(moment)).toBe(text);
    expectTypeOf<z.input<typeof Timestamp>>().toEqualTypeOf<string>();
    expectTypeOf<Sent<typeof Timestamp>>().toEqualTypeOf<Date>();
  });

  it("Should read a page of items with its count", () => {
    const names = page(z.string());
    expect(names.parse({ data: ["a"], count: 3, limit: 1, page: 0 })).toEqual({
      data: ["a"],
      count: 3,
      limit: 1,
      page: 0,
    });
    expect(
      names.safeParse({ data: [1], count: 1, limit: 1, page: 0 }).success,
    ).toBe(false);
    expectTypeOf<Page<number>>().toExtend<{
      data: number[];
      count: number;
      limit: number;
      page: number;
    }>();
  });

  it("Should fall back to the first page of 20 on a missing or odd page", () => {
    expect(PageQuery.parse({})).toEqual({ page: 0, limit: 20 });
    expect(PageQuery.parse({ page: "2", limit: "x" })).toEqual({
      page: 2,
      limit: 20,
    });
    expect(PageQuery.parse({ page: "-1", limit: "0" })).toEqual({
      page: 0,
      limit: 20,
    });
    expect(PageQuery.parse({ page: "1000", limit: "1" })).toEqual({
      page: 1000,
      limit: 1,
    });
    expect(PageQuery.parse({ page: "1001", limit: "1001" })).toEqual({
      page: 0,
      limit: 20,
    });
  });

  it("Should take a blank parameter as none", () => {
    const text = optionalParam(z.string());
    expect(text.parse("")).toBeUndefined();
    expect(text.parse("a")).toBe("a");
  });

  it("Should type a query string's parameters as sent, and as their contract reads them", () => {
    const Filter = z.object({
      from: z.iso.date(),
      open: optionalParam(z.stringbool()),
      kind: optionalParam(z.enum(["a", "b"])),
    });

    expectTypeOf<QueryParams<typeof Filter>>().toEqualTypeOf<{
      from: string;
      open?: boolean;
      kind?: "a" | "b";
    }>();
    expectTypeOf<QueryString<typeof Filter>>().toEqualTypeOf<{
      from: string;
      open?: string;
      kind?: string;
    }>();
    expectTypeOf<QueryParams<typeof PageQuery>>().toEqualTypeOf<{
      page?: number;
      limit?: number;
    }>();
  });
});

describe("editQuery", () => {
  const query = editQuery("O editFingerprint do livro");

  it("Should ask for the fingerprint its form opened with, described by the app", () => {
    const editFingerprint = "xarJw78lXdaxnnQV";
    expect(query.parse({ editFingerprint })).toEqual({ editFingerprint });
    expect(query.safeParse({}).success).toBe(false);
    expect(query.safeParse({ editFingerprint: "x".repeat(33) }).success).toBe(
      false,
    );
    expect(query.shape.editFingerprint.description).toBe(
      "O editFingerprint do livro",
    );
    expectTypeOf<QueryParams<typeof query>>().toEqualTypeOf<{
      editFingerprint: string;
    }>();
  });

  it("Should let a save leave it out where the app accepts that", () => {
    expect(query.partial().parse({})).toEqual({});
    expectTypeOf<
      QueryParams<ReturnType<typeof query.partial>>
    >().toEqualTypeOf<{ editFingerprint?: string }>();
  });
});
