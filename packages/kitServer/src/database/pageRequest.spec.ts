import { describe, expect, it } from "vitest";
import { PageRequestSchema } from "./pageRequest.js";

describe("PageRequestSchema", () => {
  it("Should give the rows' window, what's missing or malformed falling back", () => {
    expect(
      [{ page: 2, limit: 10 }, {}, { page: "x", limit: -1 }].map((asked) =>
        PageRequestSchema.parse(asked),
      ),
    ).toEqual([
      { page: 2, limit: 10, offset: 20 },
      { page: 0, limit: 20, offset: 0 },
      { page: 0, limit: 20, offset: 0 },
    ]);
  });
});
