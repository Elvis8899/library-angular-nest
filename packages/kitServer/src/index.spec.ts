import { describe, expect, it } from "vitest";
import * as kit from "./index.js";

describe("The package's entry", () => {
  it("Should export the server's pieces", () => {
    expect(Object.keys(kit)).toEqual(
      expect.arrayContaining([
        "Container",
        "injectable",
        "defineModule",
        "Command",
        "Query",
        "bind",
        "bindRoutes",
        "serveApi",
        "domainError",
        "onDomainEvent",
        "afterCommand",
        "Logger",
        "Clock",
      ]),
    );
  });
});
