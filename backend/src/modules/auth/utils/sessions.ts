import { Provider } from "@elvis8899/kit-server";
import {
  SessionAccount,
  sessionProviders,
} from "@elvis8899/kit-server/sessions";
import { authConfig } from "@modules/auth/auth.config";
import {
  accessChangedException,
  invalidRefreshTokenException,
} from "@modules/auth/domain/auth.errors";
import { User } from "@modules/user/domain/user.entity";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";

/** What an access token says of its user besides its id and access
 * version: RequestJWTPayload's own claims. */
export type AuthClaims = Pick<RequestJWTPayload, "email" | "role">;

/** A user as the sessions see it: its versions, and its email and role,
 * which the tokens carry. */
export const sessionAccountOf = (user: User): SessionAccount<AuthClaims> => ({
  id: user.id,
  tokenVersion: user.tokenVersion,
  accessVersion: user.accessVersion,
  claims: { email: user.email, role: user.role },
});

/**
 * The kit's sessions (JwtService, Sessions, AccessVersions and the
 * AccessTokenCheck every route but a public one passes), with the
 * configured secrets, audience, issuer and lifetimes, and this app's
 * refusals. They take RefreshSessionStore (this module's) and
 * AccessVersionStore (the user module's).
 */
export const authSessionProviders: readonly Provider[] = sessionProviders({
  settings: authConfig,
  errors: {
    sessionEnded: invalidRefreshTokenException,
    accessChanged: accessChangedException,
  },
});
