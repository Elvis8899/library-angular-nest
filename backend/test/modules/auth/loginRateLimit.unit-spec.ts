import { HttpError } from "@elvis8899/kit-server";
import { authConfig } from "@modules/auth/auth.config";
import { loginRateLimit } from "@modules/auth/checks/loginRateLimit";

describe("[Unit] Login's rate limit", () => {
  const keyOf = (request: { ip?: string; body?: unknown }): unknown =>
    Reflect.apply(loginRateLimit.keyGenerator ?? (() => undefined), undefined, [
      request,
    ]);

  it("Should allow the configured attempts in the configured window", () => {
    expect(loginRateLimit).toMatchObject({
      max: authConfig.loginRateLimit,
      timeWindow: authConfig.loginRateWindowSeconds * 1000,
    });
  });

  it.each([
    [
      "IP and lowercased email",
      { ip: "10.0.0.1", body: { email: "User@Example.com" } },
      "login:10.0.0.1:user@example.com",
    ],
    ["missing email", { ip: "10.0.0.1", body: {} }, "login:10.0.0.1:"],
  ])("Should count attempts by %s", (_: string, request, expected: string) => {
    expect(keyOf(request)).toBe(expected);
  });

  it("Should refuse the attempt past the limit with a 429", () => {
    const refusal: unknown = Reflect.apply(
      loginRateLimit.errorResponseBuilder ?? (() => undefined),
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
