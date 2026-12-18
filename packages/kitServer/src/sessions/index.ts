// @elvis8899/kit-server/sessions: a login's tokens from its first to its
// last, in one session model: refresh sessions whose tokens are single-use,
// with a grace for the one just replaced, access tokens held to their
// login's access version, and the open sockets closed when it moves. The
// app keeps its accounts, its claims, what moves their versions, the
// stores' adapters, its routes and its use cases.

export { AccessTokenCheck, bearerToken } from "./accessTokenCheck.js";
export {
  AccessVersionStore,
  AccessVersions,
  type AccessAnnouncement,
  type AccessChange,
  type AccessChangeListener,
  type EndedOptions,
  type SparedSession,
} from "./accessVersions.js";
export { ClaimCheck, type ClaimRequest } from "./claimCheck.js";
export {
  JwtService,
  type JwtClaimOptions,
  type JwtOptions,
  type JwtSignOptions,
  type JwtVerifyOptions,
} from "./jwtService.js";
export { MemoryRefreshSessions } from "./memoryRefreshSessions.js";
export {
  RefreshSessionStore,
  type RefreshSession,
  type RotationOutcome,
  type SessionRotation,
} from "./refreshSessions.js";
export {
  sessionProviders,
  type SessionProviderOptions,
} from "./sessionProviders.js";
export {
  Sessions,
  jwtOptionsOf,
  refreshGraceMs,
  type AccessCheck,
  type AccessClaims,
  type RefreshedAccounts,
  type RefreshedSession,
  type SessionAccount,
  type SessionErrors,
  type SessionHandshake,
  type SessionOptions,
  type SessionSettings,
  type SessionTokens,
} from "./sessions.js";
export {
  SocketSessions,
  sessionRoom,
  sessionRoomsOf,
  toUsers,
  userRoom,
  type RoomSender,
  type SessionSocket,
  type SocketClaims,
} from "./socketSessions.js";
