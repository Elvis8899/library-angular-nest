import { z } from "zod";
import { E, FPF, TE } from "../application/monads.js";
import { Clock } from "../clock/clock.js";
import { unauthorized } from "../http/httpError.js";
import { RealUUIDGeneratorService } from "../uuid/realUUIDGenerator.service.js";
import { AccessVersions } from "./accessVersions.js";
import type { ClaimCheck, ClaimRequest } from "./claimCheck.js";
import { JwtService, type JwtOptions } from "./jwtService.js";
import { RefreshSessionStore } from "./refreshSessions.js";

/** The tokens' secrets, audience, issuer and lifetimes (seconds), as the
 * apps' `auth.config.ts` reads them. */
export interface SessionSettings {
  /** The access tokens' secret. */
  secret: string;
  /** The refresh tokens' secret. */
  refreshSecret: string;
  audience: string;
  issuer: string;
  /** Seconds. */
  accessTokenTtl: number;
  /** Seconds: a refresh session ends unless refreshed within this. */
  refreshTokenTtl: number;
  /**
   * How long a replaced refresh token still refreshes, in milliseconds: a
   * refresh whose answer was lost (a dropped connection, a tab reloaded
   * meanwhile) is sent again within seconds, and gets new tokens instead
   * of ending the session as a reused token does. A minute by default:
   * longer than a client's retries, short for a stolen token.
   */
  refreshGraceMs?: number;
}

/** The app's errors for the sessions' refusals, its codes. */
export interface SessionErrors {
  /** A refresh refused: not a refresh token, its session ended or reused,
   * or the account can't refresh any more (`auth.sessionExpired`). */
  sessionEnded: () => Error;
  /** An access token from before its login's access version moved: a
   * coded 401, on which the client refreshes and tries again
   * (`auth.accessChanged`). */
  accessChanged: () => Error;
}

/** What the sessions need besides their providers. */
export interface SessionOptions {
  settings: SessionSettings;
  errors: SessionErrors;
}

/**
 * A login as the sessions see it, which the app builds from its account:
 * its id, the versions it is at, and what its access tokens say besides
 * (the app's claims: email, role, permissions…).
 */
export interface SessionAccount<Claims extends object = object> {
  id: string;
  /** Moves to end every refresh session: logout, deactivation, a new
   * password. */
  tokenVersion: number;
  /** Moves to outdate every access token: any change of what they say,
   * and whatever ends the sessions too. */
  accessVersion: number;
  claims: Claims;
}

/** A login's access and refresh tokens. */
export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

/** What every access token says besides the app's claims. */
export interface AccessClaims {
  sub: string;
  /** The login's access version when issued; absent from tokens issued
   * before they carried one, which count as version 0. */
  av?: number;
  /** The session it was issued for, whose refresh token carries the same:
   * what an `ended` spares (`AccessVersions.ended(ids, { except })`);
   * absent from tokens issued before they carried one. */
  sid?: string;
  iat: number;
  exp: number;
  aud: string;
  iss: string;
}

/** A verified refresh token's claims, which refreshing reads. */
export const RefreshClaims = z.object({
  sub: z.string(),
  ver: z.number().int(),
  sid: z.string(),
  jti: z.string(),
});
export type RefreshClaims = z.output<typeof RefreshClaims>;

/** What an access token is: current, with its claims; from before its
 * login's access changed (`outdated`), with its claims too; or not one of
 * ours (signature, audience, issuer, expiry). */
export type AccessCheck<Claims extends object = object> =
  | { status: "current" | "outdated"; claims: Claims & AccessClaims }
  | { status: "invalid" };

const HandshakeAuth = z.object({ token: z.string().min(1) });

// What a check is given when the caller gave nothing: no headers, so an
// app's claim check sees nothing to accept
const noRequest: ClaimRequest = { headers: {} };

/**
 * What a socket server asks of the sessions: its handshake's check. A
 * gateway takes `Sessions` as this, typed by the app's claims
 * (`constructor(private readonly sessions: SessionHandshake<Claims>)`,
 * still `injectable(Gateway, [Sessions])`), so its spec stands in for it
 * with `{ handshake: vi.fn(() => Promise.resolve(claims)) }`, without a
 * cast.
 */
export interface SessionHandshake<Claims extends object = object> {
  handshake: (
    auth: unknown,
    request?: ClaimRequest,
  ) => Promise<Claims & AccessClaims>;
}

/** The default grace of a replaced refresh token: a minute. */
export const refreshGraceMs = 60_000;

/** JwtService's defaults from the settings: the access tokens'. */
export const jwtOptionsOf = (settings: SessionSettings): JwtOptions => ({
  secret: settings.secret,
  signOptions: {
    audience: settings.audience,
    issuer: settings.issuer,
    expiresIn: settings.accessTokenTtl,
  },
  verifyOptions: { audience: settings.audience, issuer: settings.issuer },
});

/**
 * A login's sessions, from its first tokens to its last: the token pair
 * issued for a login (`start`), a refresh token checked and its session
 * rotated, with a grace for the token just replaced (`refreshClaims`, then
 * `rotate`), and the one check of an access token (`verifyAccess`), which
 * every request's (`AccessTokenCheck`) and every socket's handshake
 * (`handshake`) ask, with the app's claim check if it has one
 * (`ClaimCheck`). The app keeps the accounts: it finds them, decides who
 * may log in or refresh, and moves their versions.
 */
export class Sessions {
  private readonly settings: SessionSettings;
  private readonly graceMs: number;
  /** The app's errors for the sessions' refusals. */
  readonly errors: SessionErrors;

  constructor(
    { settings, errors }: SessionOptions,
    private readonly jwt: JwtService,
    private readonly store: RefreshSessionStore,
    private readonly versions: AccessVersions,
    private readonly clock: Clock,
    private readonly uuids: RealUUIDGeneratorService,
    private readonly claimCheck?: ClaimCheck,
  ) {
    this.settings = settings;
    this.graceMs = settings.refreshGraceMs ?? refreshGraceMs;
    this.errors = errors;
  }

  /**
   * A new refresh session for the account, its expired ones removed at
   * the same time: a login, or a new password's tokens.
   */
  start = (account: SessionAccount): TE.TaskEither<Error, SessionTokens> => {
    const now = this.clock.now();
    const session = {
      sid: this.uuids.generateUUID(),
      jti: this.uuids.generateUUID(),
    };
    return FPF.pipe(
      this.store.deleteExpired(account.id, now),
      TE.chain(() =>
        this.store.create({
          id: session.sid,
          userId: account.id,
          currentJti: session.jti,
          expiresAt: this.expiryFrom(now),
        }),
      ),
      TE.chain(() => this.sign(account, session)),
    );
  };

  /**
   * A refresh token's claims, once its signature, audience, issuer and
   * expiry check out; refused (`sessionEnded`) otherwise, or when it has
   * no session (a token issued before sessions rotated). The app then
   * finds its account (`sub`) and decides whether it may still refresh.
   */
  refreshClaims = (refreshToken: string): TE.TaskEither<Error, RefreshClaims> =>
    FPF.pipe(
      TE.tryCatch(
        () =>
          this.jwt.verifyAsync<object>(refreshToken, {
            secret: this.settings.refreshSecret,
            audience: this.settings.audience,
            issuer: this.settings.issuer,
          }),
        () => this.errors.sessionEnded(),
      ),
      TE.chainEitherK((claims) =>
        E.tryCatch(
          () => RefreshClaims.parse(claims),
          () => this.errors.sessionEnded(),
        ),
      ),
    );

  /**
   * The session of a refresh token rotated, and the account's new tokens.
   * Refused (`sessionEnded`) when the token is another account's, its
   * version is past (its sessions ended), or it was used before: then the
   * whole session ends, since it may have been stolen, both the thief and
   * the owner logging in again. But the token just replaced rotates once
   * more within the grace (`refreshGraceMs`): its answer may have been
   * lost, and the browser sends it again.
   */
  rotate = (
    claims: RefreshClaims,
    account: SessionAccount,
  ): TE.TaskEither<Error, SessionTokens> => {
    if (claims.sub !== account.id || claims.ver !== account.tokenVersion)
      return TE.left(this.errors.sessionEnded());
    const now = this.clock.now();
    const next = { sid: claims.sid, jti: this.uuids.generateUUID() };
    return FPF.pipe(
      this.store.rotate({
        id: claims.sid,
        jti: claims.jti,
        newJti: next.jti,
        expiresAt: this.expiryFrom(now),
        now,
        reusableSince: new Date(now.getTime() - this.graceMs),
      }),
      TE.chain((rotated) =>
        rotated
          ? this.sign(account, next)
          : FPF.pipe(
              this.store.deleteById(claims.sid),
              TE.chain(() => TE.left(this.errors.sessionEnded())),
            ),
      ),
    );
  };

  /**
   * The one check of an access token: verified with the access secret,
   * audience and issuer, given to the app's claim check with what sent it
   * (`request`: its headers; none, the check sees no headers), then held
   * to its login's current access version. A token the claim check refuses
   * is `invalid`. Rejects only when the access versions can't be read, or
   * the claim check rejects.
   */
  verifyAccess = async <Claims extends object = object>(
    token: string,
    request: ClaimRequest = noRequest,
  ): Promise<AccessCheck<Claims>> => {
    const claims = await this.jwt
      .verifyAsync<Claims & AccessClaims>(token)
      .catch(() => undefined);
    if (claims === undefined) return { status: "invalid" };
    if (this.claimCheck && !(await this.claimCheck.accepts(claims, request)))
      return { status: "invalid" };
    const current = await this.versions.isCurrent(claims.sub, claims.av ?? 0)();
    if (E.isLeft(current)) throw current.left;
    return { status: current.right ? "current" : "outdated", claims };
  };

  /**
   * The claims of the access token a socket's handshake sends
   * (`auth.token`), checked as every request's and current: an outdated
   * one is refused too, the client refreshing it and connecting again.
   * `request` is what the app's claim check reads, the handshake itself
   * (Socket.IO's `socket.handshake`, its headers). Rejects with a 401 a
   * missing, invalid or outdated token, one the claim check refuses, or
   * one whose access version can't be read.
   */
  handshake = async <Claims extends object = object>(
    auth: unknown,
    request?: ClaimRequest,
  ): Promise<Claims & AccessClaims> => {
    const parsed = HandshakeAuth.safeParse(auth);
    if (!parsed.success) throw unauthorized();
    const checked = await this.verifyAccess<Claims>(
      parsed.data.token,
      request,
    ).catch(() => undefined);
    if (checked?.status !== "current") throw unauthorized();
    return checked.claims;
  };

  private expiryFrom = (now: Date): Date =>
    new Date(now.getTime() + this.settings.refreshTokenTtl * 1000);

  // The access token says the app's claims, the access version and its
  // session; the refresh token too, with the token version that ends it
  // and the jti that makes it single-use
  private sign = (
    account: SessionAccount,
    { sid, jti }: { sid: string; jti: string },
  ): TE.TaskEither<Error, SessionTokens> => {
    const payload = {
      sub: account.id,
      ...account.claims,
      av: account.accessVersion,
      sid,
    };
    return TE.tryCatch(async () => {
      const [accessToken, refreshToken] = await Promise.all([
        this.jwt.signAsync(payload),
        this.jwt.signAsync(
          { ...payload, ver: account.tokenVersion, jti },
          {
            secret: this.settings.refreshSecret,
            expiresIn: this.settings.refreshTokenTtl,
          },
        ),
      ]);
      return { accessToken, refreshToken };
    }, E.toError);
  };
}
