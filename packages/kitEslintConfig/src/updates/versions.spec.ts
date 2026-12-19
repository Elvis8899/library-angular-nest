import { describe, expect, it } from "vitest";
import { changeBetween, isNewer, readVersion } from "./versions.js";

const version = (text: string) => {
  const read = readVersion(text);
  if (read === undefined) {
    throw new Error(`${text} isn't a version`);
  }
  return read;
};

describe("isNewer", () => {
  it.each([
    ["1.10.0", "1.9.9", true],
    ["1.2", "1.2.1", false],
    ["1.2.1", "1.2", true],
    ["1.0.0", "1.0.0-rc.1", true],
    ["1.0.0-rc.1", "1.0.0", false],
    ["1.0.0", "1.0.0", false],
  ])("Should tell whether %s is newer than %s", (next, current, newer) => {
    expect(isNewer(version(next), version(current))).toBe(newer);
  });
});

describe("changeBetween", () => {
  it.each([
    ["18", "19", "major"],
    ["4.57", "4.58", "minor"],
    ["1.0.0", "1.0.1", "patch"],
    ["1.0.0.1", "1.0.0.2", "patch"],
  ])("Should name the change from %s to %s", (current, next, change) => {
    expect(changeBetween(version(current), version(next))).toBe(change);
  });
});
