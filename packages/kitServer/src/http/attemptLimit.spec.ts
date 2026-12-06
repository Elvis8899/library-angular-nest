import { describe, expect, it } from "vitest";
import { attemptKey, attemptLimit } from "./attemptLimit.js";
import { HttpError } from "./httpError.js";

describe("attemptLimit", () => {
  const login = attemptLimit({
    name: "login",
    max: 10,
    windowSeconds: 60,
    keyFields: ["email"],
    message: "Muitas tentativas de login. Tente novamente em instantes.",
  });

  it("Should count a route's attempts in its window, once the body is read", () => {
    expect(login).toMatchObject({
      max: 10,
      timeWindow: 60_000,
      hook: "preHandler",
    });
  });

  it.each([
    [
      "its name, the IP and the lowercased fields",
      { ip: "10.0.0.1", body: { email: "User@Example.com" } },
      "login:10.0.0.1:user@example.com",
    ],
    ["a missing field", { ip: "10.0.0.1", body: {} }, "login:10.0.0.1:"],
    [
      "a field that isn't text",
      { ip: "10.0.0.1", body: { email: 42 } },
      "login:10.0.0.1:",
    ],
    ["no body or IP", {}, "login::"],
  ])("Should count attempts by %s", (_, request, key) => {
    expect(attemptKey({ name: "login", keyFields: ["email"] })(request)).toBe(
      key,
    );
  });

  it("Should key the route's counters so", () => {
    const key: unknown = Reflect.apply(
      login.keyGenerator ?? (() => undefined),
      undefined,
      [{ ip: "10.0.0.1", body: { email: "Ana@x.com" } }],
    );

    expect(key).toBe("login:10.0.0.1:ana@x.com");
  });

  it("Should count by the IP alone without key fields", () => {
    expect(
      attemptKey({ name: "checkDocument" })({
        ip: "10.0.0.1",
        body: { code: "x" },
      }),
    ).toBe("checkDocument:10.0.0.1");
  });

  it("Should refuse the attempt past the limit with a 429 and its message", () => {
    const refusal: unknown = Reflect.apply(
      login.errorResponseBuilder ?? (() => undefined),
      undefined,
      [{}, {}],
    );

    expect(refusal).toBeInstanceOf(HttpError);
    expect(refusal).toMatchObject({
      status: 429,
      body: {
        statusCode: 429,
        message: "Muitas tentativas de login. Tente novamente em instantes.",
      },
    });
  });
});
