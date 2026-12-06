import type { AccessClaims } from "./sessions.js";

/**
 * What a claim check sees of what sent the token: its headers, an HTTP
 * request's or a socket handshake's. Fastify's request and Socket.IO's
 * `socket.handshake` are both one, so the check reads the same `host` (or
 * any header) whichever asked.
 */
export interface ClaimRequest {
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
}

/**
 * The app's own check of an access token's claims against what sent it,
 * beyond the kit's (signature, audience, issuer, expiry, access version):
 * a tenant's token used on another tenant's host, say. Named once in
 * `sessionProviders({ claimCheck })`, it is asked by every request's
 * check (`AccessTokenCheck`) and every socket's handshake
 * (`Sessions.handshake`) alike, after the token verifies and before its
 * access version is read. False refuses the token as an invalid one: a 401
 * without a code, on which the client logs out (a socket: refused in its
 * handshake). A rejection is the request's error (a 500; the handshake
 * refuses).
 *
 * A class the container builds, so it takes the app's providers
 * (`injectable(SchoolClaims, [SchoolResolver])`); its module lists what it
 * takes in its `uses`.
 */
export abstract class ClaimCheck<Claims extends object = object> {
  abstract accepts(
    claims: Claims & AccessClaims,
    request: ClaimRequest,
  ): boolean | Promise<boolean>;
}
