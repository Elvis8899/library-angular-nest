import { describe, expect, it } from "vitest";
import { errorCodes, locales } from "./errors.js";

describe("error codes", () => {
  it("Should list each code once, named <module>.<what>", () => {
    expect(new Set(errorCodes).size).toBe(errorCodes.length);
    expect(
      errorCodes.filter(
        (code) =>
          code !== "unknown" && !/^[a-z][a-zA-Z]*\.[a-z][a-zA-Z]*$/.test(code),
      ),
    ).toEqual([]);
  });
});

describe("error locales", () => {
  it("Should write every error in Portuguese first, then English", () => {
    expect(locales).toEqual(["pt-BR", "en-US"]);
  });
});
