import { z } from "zod";
import { loggerOnLeftR } from "../application/handleLog.js";
import { E, FPF, O, RTE, TE } from "../application/monads.js";
import { Clock } from "../clock/clock.js";
import { unauthorized } from "../http/httpError.js";
import type { Logger } from "../logger/logger.js";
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

/** The app's accounts, as a refresh asks of them. */
export interface RefreshedAccounts<User> {
  /** The account a refresh token is for, by its id, read fresh: none once
   * it's gone. */
  find: (userId: string) => TE.TaskEither<Error, O.Option<User>>;
  /** Whether it may still refresh: active, not deactivated or pending. */
  mayRefresh: (user: User) => boolean;
  /** It as the sessions see it, what its new tokens say. */
  account: (user: User) => SessionAccount;
}

/** A refresh: the account as `find` read it, and its new tokens. */
export interface RefreshedSession<User> {
  user: User;
  tokens: SessionTokens;
  /** The session rotated, which the refresh token names. */
  sid: string;
  /** Whether it was the token the last refresh had just replaced, sent
   * again within the grace: what an app's audit may note. */
  replayed: boolean;
}

// A verified refresh token's claims, which refreshing reads
const RefreshClaims = z.object({
  sub: z.string(),
  ver: z.number().int(),
  sid: z.string(),
  jti: z.string(),
});
type RefreshClaims = z.output<typeof RefreshClaims>;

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
 * rotated, with a grace for the token just replaced (`refresh`), one
 * session ended (`end`), and the one check of an access token (`verifyAccess`), which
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
   * A refresh: the token checked (signature, audience, issuer, expiry, a
   * session), its account found and allowed by the app, its session
   * rotated, and new tokens signed with the account as it is now. Refused
   * (`sessionEnded`) when any of those fails, when its version is past (its
   * sessions ended), or when the token was used before: then the whole
   * session ends, since it may have been stolen, both the thief and the
   * owner logging in again. But the token just replaced refreshes once more
   * within the grace (`refreshGraceMs`): its answer may have been lost, and
   * the browser sends it again (`replayed`).
   *
   * A pipeline's step as it is, its failure logged (`perform` can't type a
   * method generic in the app's user):
   *
   *   this.sessions.refresh(refreshToken, {
   *     find: this.users.findById,
   *     mayRefresh: (user) => user.active,
   *     account: sessionAccountOf,
   *   })
   */
  refresh = <User>(
    refreshToken: string,
    accounts: RefreshedAccounts<User>,
  ): RTE.ReaderTaskEither<{ logger: Logger }, Error, RefreshedSession<User>> =>
    FPF.pipe(
      RTE.fromTaskEither(this.refreshed(refreshToken, accounts)),
      RTE.tapError(RTE.fromReaderK(loggerOnLeftR("Sessions.refresh failed"))),
    );

  private refreshed = <User>(
    refreshToken: string,
    { find, mayRefresh, account: accountOf }: RefreshedAccounts<User>,
  ): TE.TaskEither<Error, RefreshedSession<User>> =>
    FPF.pipe(
      this.refreshClaims(refreshToken),
      TE.chain((claims) =>
        FPF.pipe(
          find(claims.sub),
          TE.chain(TE.fromOption(() => this.errors.sessionEnded())),
          TE.filterOrElse(mayRefresh, () => this.errors.sessionEnded()),
          TE.chain((user) =>
            FPF.pipe(
              this.rotate(claims, accountOf(user)),
              TE.map((rotated) => ({ user, sid: claims.sid, ...rotated })),
            ),
          ),
        ),
      ),
    );

  /**
   * Ends the session an access token belongs to (its claims' `sub` and
   * `sid`), the login's others going on: logging out of one device. Its
   * refresh tokens are refused for good, whichever it was rotated to; its
   * access tokens at once, as outdated ones, so a tab still holding one
   * refreshes, is refused and logs in again; its open sockets close. A
   * process that restarts forgets the access tokens' part: one not expired
   * yet passes again until it does, `accessTokenTtl` at most.
   *
   * A token from before access tokens carried `sid` names no session, and
   * ends none. To log out everywhere, the app moves the login's versions
   * and tells `AccessVersions.ended([userId])`.
   */
  end = ({
    sub,
    sid,
  }: {
    sub: string;
    sid?: string | undefined;
  }): TE.TaskEither<Error, void> =>
    sid === undefined
      ? TE.right(undefined)
      : FPF.pipe(
          this.store.deleteById(sid),
          TE.map(() => {
            const now = this.clock.now();
            // A refresh that rotated just before may still be signing
            const until =
              now.getTime() + this.settings.accessTokenTtl * 1000 + 60_000;
            this.versions.endedSession(
              { userId: sub, sid },
              { now, until: new Date(until) },
            );
          }),
        );

  private refreshClaims = (
    refreshToken: string,
  ): TE.TaskEither<Error, RefreshClaims> =>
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

  // The session rotated and the account's new tokens, or, its token used
  // before, the session ended
  private rotate = (
    claims: RefreshClaims,
    account: SessionAccount,
  ): TE.TaskEither<Error, { tokens: SessionTokens; replayed: boolean }> => {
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
      TE.chain((outcome) =>
        outcome === "refused"
          ? FPF.pipe(
              this.store.deleteById(claims.sid),
              TE.chain(() => TE.left(this.errors.sessionEnded())),
            )
          : FPF.pipe(
              this.sign(account, next),
              TE.map((tokens) => ({
                tokens,
                replayed: outcome === "replayed",
              })),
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
    const current = await this.versions.isCurrent(
      claims.sub,
      claims.av ?? 0,
      claims.sid,
    )();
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
