import { tooManyRequests } from "@elvis8899/kit-server";
import type { RateLimitOptions } from "@fastify/rate-limit";
import { authConfig } from "@modules/auth/auth.config";
import { z } from "zod";

const LoginBody = z.object({ email: z.string() });

/**
 * Who a login attempt counts for: its client IP and email. Including the
 * email keeps the limit per account when every request arrives from the
 * same proxy IP (see TRUST_PROXY), instead of sharing one limit between all
 * users.
 */
export const loginAttemptKey = (request: {
  ip?: string;
  body?: unknown;
}): string => {
  const body = LoginBody.safeParse(request.body);
  const email = body.success ? body.data.email.toLowerCase() : "";
  return `${request.ip ?? ""}:${email}`;
};

/** Login's attempts per client IP and email within the window, counted
 * once the body is read; the next one is a 429. */
export const loginRateLimit: RateLimitOptions = {
  max: authConfig.loginRateLimit,
  timeWindow: authConfig.loginRateWindowSeconds * 1000,
  hook: "preHandler",
  keyGenerator: loginAttemptKey,
  errorResponseBuilder: () =>
    tooManyRequests(
      "Muitas tentativas de login. Tente novamente em instantes.",
    ),
};
