import { HttpError } from "@elvis8899/kit-server";
import {
  loginAttemptKey,
  loginRateLimit,
} from "@modules/auth/checks/loginRateLimit";

describe("[Unit] Login's rate limit", () => {
  it.each([
    [
      "IP and lowercased email",
      { ip: "10.0.0.1", body: { email: "User@Example.com" } },
      "10.0.0.1:user@example.com",
    ],
    ["missing email", { ip: "10.0.0.1", body: {} }, "10.0.0.1:"],
    ["non-string email", { ip: "10.0.0.1", body: { email: 42 } }, "10.0.0.1:"],
    ["missing body and IP", {}, ":"],
  ])("Should count attempts by %s", (_: string, request, expected: string) => {
    expect(loginAttemptKey(request)).toBe(expected);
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
