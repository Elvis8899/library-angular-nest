import { authConfig } from "@modules/auth/auth.config";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

const e2e = useE2eApp({ authCheck: new MockAuthCheckBuilder().build() });

describe("[e2e] POST /v1/login rate limit", () => {
  const login = async (email: string) =>
    (
      await e2e.refusal.post("login", {
        body: { email, password: "wrong-password" },
      })
    ).status;

  it("Should respond 429 after too many attempts for the same email", async () => {
    // Given the allowed number of failed attempts for one email
    for (let i = 0; i < authConfig.loginRateLimit; i++) {
      expect(await login("target@example.com")).toBe(HttpStatus.UNAUTHORIZED);
    }

    // Then the next attempt is throttled, regardless of email case
    expect(await login("TARGET@example.com")).toBe(
      HttpStatus.TOO_MANY_REQUESTS,
    );

    // And other accounts are not affected
    expect(await login("someone-else@example.com")).toBe(
      HttpStatus.UNAUTHORIZED,
    );
  });
});
