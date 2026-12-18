import { describe, expect, it } from "vitest";
import { parseTrustProxy } from "./trustProxy.js";

describe("parseTrustProxy", () => {
  it.each([
    ["unset", undefined, false],
    ["blank", "  ", false],
    ["false", "false", false],
    ["true", " true ", true],
    ["one CIDR", "172.18.0.0/16", ["172.18.0.0/16"]],
    ["a list", "10.0.0.1, 172.18.0.0/16,", ["10.0.0.1", "172.18.0.0/16"]],
  ])("Should read %s", (_, value, expected) => {
    expect(parseTrustProxy(value)).toEqual(expected);
  });
});
