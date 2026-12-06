// @elvis8899/kit-server/sessions: a login's tokens from its first to its
// last, in one session model: refresh sessions whose tokens are single-use,
// with a grace for the one just replaced, and access tokens held to their
// login's access version. The app keeps its accounts, its claims, what
// moves their versions, the stores' adapters, its routes and its use cases.

export { AccessTokenCheck, bearerToken } from "./accessTokenCheck.js";
export { AccessVersionStore, AccessVersions } from "./accessVersions.js";
export {
  JwtService,
  type JwtClaimOptions,
  type JwtOptions,
  type JwtSignOptions,
  type JwtVerifyOptions,
} from "./jwtService.js";
export {
  RefreshSessionStore,
  rotatedSession,
  rotationUpdates,
  type RefreshSession,
  type SessionRotation,
} from "./refreshSessions.js";
export {
  sessionProviders,
  type SessionProviderOptions,
} from "./sessionProviders.js";
export {
  RefreshClaims,
  Sessions,
  jwtOptionsOf,
  refreshGraceMs,
  type AccessCheck,
  type AccessClaims,
  type SessionAccount,
  type SessionErrors,
  type SessionOptions,
  type SessionSettings,
  type SessionTokens,
} from "./sessions.js";
