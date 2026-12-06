import { attemptLimit } from "@elvis8899/kit-server";
import { authConfig } from "@modules/auth/auth.config";

/**
 * Login's attempts per client IP and email within the window, counted once
 * the body is read; the next one is a 429. Including the email keeps the
 * limit per account when every request arrives from the same proxy IP (see
 * TRUST_PROXY), instead of sharing one limit between all users.
 */
export const loginRateLimit = attemptLimit({
  name: "login",
  max: authConfig.loginRateLimit,
  windowSeconds: authConfig.loginRateWindowSeconds,
  keyFields: ["email"],
  message: "Muitas tentativas de login. Tente novamente em instantes.",
});
