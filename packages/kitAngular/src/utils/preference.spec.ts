import { blockStorage } from "@elvis8899/kit-angular-testing";
import {
  readPreference,
  readPreferenceText,
  writePreference,
} from "./preference";

describe("preference", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("Should read back a choice remembered, or the fallback", () => {
    expect(readPreference("sort", ["a", "b"], "a")).toBe("a");
    writePreference("sort", "b");
    expect(readPreference("sort", ["a", "b"], "a")).toBe("b");
    // A value no longer offered
    writePreference("sort", "c");
    expect(readPreference("sort", ["a", "b"], "a")).toBe("a");
  });

  it("Should forget the choice when storage is blocked", () => {
    blockStorage();
    expect(() => writePreference("sort", "b")).not.toThrow();
    expect(readPreference("sort", ["a", "b"], "a")).toBe("a");
  });

  it("Should read back any text, or none", () => {
    expect(readPreferenceText("week")).toBe("");
    writePreference("week", "2026-10-05");
    expect(readPreferenceText("week")).toBe("2026-10-05");
    blockStorage();
    expect(readPreferenceText("week")).toBe("");
  });
});
