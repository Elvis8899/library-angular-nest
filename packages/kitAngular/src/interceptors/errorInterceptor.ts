import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
  HttpStatusCode,
} from "@angular/common/http";
import {
  inject,
  Injector,
  ProviderToken,
  runInInjectionContext,
  untracked,
} from "@angular/core";
import type { ErrorCode } from "@elvis8899/kit-routes";
import {
  catchError,
  identity,
  MonoTypeOperatorFunction,
  Observable,
  of,
  retry,
  switchMap,
  throwError,
  timer,
} from "rxjs";
import { API_URL } from "../api/apiService";
import { inLanguage } from "../errors/apiError";
import type { BrowserLogin, LoginTokens } from "../session/browserLogin";
import { Logger } from "../utils/logger";

const log = new Logger("ErrorInterceptor");

/** An API error's body, as `errorOf` gets it: JSON with a `message`. */
export type ApiErrorBodyOf = { message: unknown; code?: unknown } & object;

/** What a refresh, a login again or a renewal gives: the access token the
 * request goes again with (the app's credentials, which hold more). */
export interface RenewedAccess {
  readonly accessToken: string;
}

/**
 * What `errorInterceptor` asks of the app's session when the API refuses a
 * request. The kit decides when, and in which order; the app answers: its
 * login, where the login page is and, if it wants them, a login again over
 * the page, the refusals new tokens fix (a password to change) and where a
 * changed access goes. Each method but `goToLogin` runs in the
 * interceptor's injection context. The app extends it in an injectable class and names that class
 * as the interceptor's `session`:
 *
 *   @Injectable({ providedIn: "root" })
 *   export class AppSession extends SessionRecovery {
 *     readonly login = inject(CredentialsService);
 *     private readonly _router = inject(Router);
 *     goToLogin() { void this._router.navigate(["/login"]); }
 *   }
 */
export abstract class SessionRecovery {
  /** This browser's login (`BrowserLogin`), which a 401 refreshes: a
   * refused token another request or tab already replaced goes again with
   * the stored one, without a refresh. */
  abstract readonly login: Pick<
    BrowserLogin<LoginTokens>,
    "current" | "refresh" | "replaced" | "end"
  >;

  /** Goes to the login page, the login forgotten. */
  abstract goToLogin(): void;

  /** The session ended (a 401 nothing fixed, or a guard's 403; a socket
   * whose refresh the API refused): forgets the login and goes to the login
   * page; or, when another account logged in meanwhile in another tab, the
   * app loads anew with its login, which stays. */
  end(): void {
    if (this.login.end()) this.goToLogin();
  }

  /** After the API refused the refresh (the session ended on the server),
   * never after one lost on the way or that the API failed to answer: a
   * login over the page, which keeps what the screen holds, whose tokens
   * the request goes again with; undefined (by default, or when the person
   * leaves it) ends the session. It gets the request, to skip those that
   * shouldn't ask (logging out). */
  loginAgain(
    _request: HttpRequest<unknown>,
  ): Observable<RenewedAccess | undefined> {
    return of(undefined);
  }

  /** Coded refusals that new tokens fix, on the first try or the retried
   * one, by code (`auth.passwordChangeRequired`: the new password asked
   * over the page). The request goes again with the tokens, and fails with
   * the refusal when they're undefined. None by default. An app's override
   * is typed `SessionRecovery["renewals"]`, so its keys are still checked
   * against the app's error codes. */
  readonly renewals: Partial<
    Record<ErrorCode, () => Observable<RenewedAccess | undefined>>
  > = {};

  /** The 401's code for a token older than the account's access, not
   * expired (kit-server's sessions: `auth.accessChanged`). It refreshes like
   * any 401, but when the request sent again gets a guard's 403, the new
   * access no longer opens it: `lostAccess` instead of the end of the
   * session. None by default, so a guard's 403 always ends it. */
  readonly accessChangedCode: ErrorCode | undefined = undefined;

  /** After `accessChangedCode`, the request sent again got a guard's 403:
   * go where the access still opens (home), and give the error the request
   * fails with; undefined (by default) ends the session as any guard's 403
   * does. */
  lostAccess(): unknown {
    return undefined;
  }
}

/** How `errorInterceptor` recovers the app's session and turns the API's
 * errors into what callers get. Each function runs in the interceptor's
 * injection context, so it can `inject`. */
export interface ErrorInterceptorOptions {
  /** The app's `SessionRecovery`, injected for each request. */
  session: ProviderToken<SessionRecovery>;
  /** What a failed request's caller gets for an answer that isn't the
   * API's JSON: a proxy's page (nginx's 502 while the API restarts), plain
   * text or nothing. */
  unknownError: () => unknown;
  /** The screen's language: an API error's text is its `messages`' in it
   * (`inLanguage`), else in `fallbackLanguage`, else its `message` as it
   * came. Without either, the error goes as it came. */
  language?: () => string | null | undefined;
  /** The language an API error's text falls back to (the API's first). */
  fallbackLanguage?: string;
  /** What a failed request's caller gets for an API error (JSON with a
   * `message`), for an app that makes the texts itself (`errors.<code>`
   * translated on the client); `language` is then unused. */
  errorOf?: (body: ApiErrorBodyOf) => unknown;
  /** The requests whose 401 is no expired token, which neither refresh nor
   * end the session: by default those to the API's `login` and `refresh`
   * (`API_URL` + `/login` and `/refresh` exactly, so `users/me/login` is
   * an ordinary route). */
  isAuthRequest?: (request: HttpRequest<unknown>) => boolean;
  /** Whether a read lost on the way is tried again before it fails (true
   * by default). */
  retryReads?: boolean;
  /** Whether a refresh (a request to the API's `refresh`) lost on the way is tried
   * again like a read (false by default). Only with an API that accepts the
   * refresh token it just replaced for a while (kit-server's sessions,
   * `refreshGraceMs`): elsewhere, a refresh it did receive, sent again,
   * ends the session. */
  retryRefresh?: boolean;
}

// The API's own login and refresh, under its prefix: a route of the app's
// whose path only ends in one (users/me/login) is an ordinary request
const authUrlsOf = (apiUrl: string) => {
  const url = apiUrl.replace(/\/$/, "");
  return { login: `${url}/login`, refresh: `${url}/refresh` };
};

// HttpErrorResponse types its status as a plain number
const unauthorized: number = HttpStatusCode.Unauthorized;
const forbidden: number = HttpStatusCode.Forbidden;

// A read lost on the way is tried again before it fails, never a write, as
// it may have been saved before the answer was lost. With no answer (the
// signal dropped) twice, after 1 and 2 seconds: on a weak connection the
// next try usually works. With a proxy's 502/503/504 (the API restarting,
// as in a deploy) up to five times, 1 to 5 seconds apart: about 15
// seconds, longer than an API takes to start
const restarting = new Set<number>([
  HttpStatusCode.BadGateway,
  HttpStatusCode.ServiceUnavailable,
  HttpStatusCode.GatewayTimeout,
]);
/** How often a read with no answer is tried again (for specs that wait
 * through the tries). */
export const readRetries = 2;
/** How often a read the API's proxy refused while it restarts is tried
 * again. */
export const restartRetries = 5;
/** The wait before the nth try again: n times this. */
export const retryDelayMs = 1000;
const triesAgain = (error: HttpErrorResponse, attempt: number): boolean =>
  restarting.has(error.status) ||
  (error.status === 0 && attempt <= readRetries);
const retryLost: MonoTypeOperatorFunction<HttpEvent<unknown>> = retry({
  count: restartRetries,
  delay: (error: HttpErrorResponse, attempt) =>
    triesAgain(error, attempt)
      ? timer(attempt * retryDelayMs)
      : throwError(() => error),
});

// The code of an API error's body (user.emailTaken), if it has one
const codeOf = (body: unknown): string | undefined =>
  typeof body === "object" &&
  body !== null &&
  "code" in body &&
  typeof body.code === "string"
    ? body.code
    : undefined;

// A guard's 403 (the role can't open the route). A 403 with a code is a
// domain refusal: shown like other API errors
const refusedByGuard = (response: HttpErrorResponse): boolean =>
  response.status === forbidden && codeOf(response.error) === undefined;

// A 401, or a guard's 403
const endsSession = (response: HttpErrorResponse): boolean =>
  response.status === unauthorized || refusedByGuard(response);

// The access token the request carries, if `authInterceptor` gave it one
const tokenOf = (request: HttpRequest<unknown>): string | undefined =>
  request.headers.get("Authorization")?.replace(/^Bearer /, "");

const isApiError = (body: unknown): body is ApiErrorBodyOf =>
  typeof body === "object" && body !== null && "message" in body;

// The API's answers that say nothing of the token it got: ask again later
const askAgainLater = new Set<number>([
  HttpStatusCode.RequestTimeout,
  HttpStatusCode.TooManyRequests,
]);

// Whether the API itself refused a refresh: a 401, or another 4xx with its
// JSON. Not one that got no answer (0), a proxy's page (a firewall's 403, a
// captive portal's 200), a 5xx, coded or not (kit-server's `unknown`, when
// its database fails), nor a 429: the session may still be valid
const refusesRefresh = ({ status, error }: HttpErrorResponse): boolean =>
  status === unauthorized ||
  (status >= 400 &&
    status < 500 &&
    !askAgainLater.has(status) &&
    isApiError(error));

// The error each session's last refresh failed with, when the API didn't
// refuse it. The login's `refresh()` gives back only that error, which may
// be the app's `unknownError()`: the request it answered recognizes it here
const lostRefreshes = new WeakMap<SessionRecovery, { error: unknown }>();

/**
 * The API's errors, for every request, recovered in this order, the app's
 * session (`SessionRecovery`) answering each step:
 *
 * 1. a read lost on the way (no answer, a proxy's 502/503/504) is tried
 *    again, and with `retryRefresh` the refresh too;
 * 2. a coded refusal one of the session's `renewals` fixes: its new tokens,
 *    and the request once more with them;
 * 3. a 401 (but on login and refresh, whose callers decide), for a token
 *    replaced while the request was on its way: the request once more with
 *    the stored one. For the login's own token: new ones (the login's
 *    `refresh`), or when the API refuses the refresh a login again
 *    (`loginAgain`), and the request once more with them. A refresh the API
 *    didn't refuse (no connection, a proxy's 502, a 5xx, a 429) keeps the
 *    login: the request fails with the refresh's error, and the next one
 *    refreshes again;
 * 4. the request sent again after a refresh isn't refreshed again: only a renewal it asks
 *    for is answered, and after the session's `accessChangedCode` a
 *    guard's 403 is `lostAccess` instead of the end of the session;
 * 5. what's left fails: a 401, or a guard's 403 (no code), ends the
 *    session (`end`), and the caller gets the API's error in the screen's
 *    `language` (or as `errorOf` makes it), or `unknownError()` for an
 *    answer that isn't the API's JSON.
 *
 *   withInterceptors([authInterceptor({ … }), errorInterceptor({ session: AppSession, unknownError })])
 */
export const errorInterceptor =
  (options: ErrorInterceptorOptions): HttpInterceptorFn =>
  (
    request: HttpRequest<unknown>,
    next: HttpHandlerFn,
  ): Observable<HttpEvent<unknown>> => {
    const injector = inject(Injector);
    const run = <T>(option: () => T): T =>
      runInInjectionContext(injector, option);
    const session = inject(options.session);
    const authUrls = authUrlsOf(inject(API_URL));
    const isRefresh = request.url === authUrls.refresh;
    const isAuthRequest = options.isAuthRequest
      ? options.isAuthRequest(request)
      : isRefresh || request.url === authUrls.login;
    const retries =
      (request.method === "GET" && options.retryReads !== false) ||
      (options.retryRefresh === true && isRefresh);

    const errorOf = (body: ApiErrorBodyOf): unknown =>
      options.errorOf
        ? options.errorOf(body)
        : inLanguage(body, [options.language?.(), options.fallbackLanguage]);

    const fail = (error: unknown) => {
      log.error("Request error", error, request.urlWithParams, request.method);
      return throwError(() => error);
    };

    // What nothing recovered: the session ends or not, and the caller gets
    // its error
    const refused = (response: HttpErrorResponse) => {
      if (endsSession(response) && !isAuthRequest) run(() => session.end());
      const body: unknown = response.error;
      const error = isApiError(body)
        ? run(() => errorOf(body))
        : run(options.unknownError);
      if (isAuthRequest) {
        if (refusesRefresh(response)) lostRefreshes.delete(session);
        else lostRefreshes.set(session, { error });
      }
      return fail(error);
    };

    const renewalOf = (response: HttpErrorResponse) => {
      const code = codeOf(response.error);
      return code === undefined
        ? undefined
        : session.renewals[code as ErrorCode];
    };

    const withToken = ({ accessToken }: RenewedAccess) =>
      request.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } });

    // The request once more, with the tokens a refresh, a login or a
    // renewal gave; `first` is what the try before got, which fails it when
    // there are none
    const sendAgain = (
      tokens: RenewedAccess | undefined,
      first: HttpErrorResponse,
    ): Observable<HttpEvent<unknown>> =>
      tokens
        ? next(withToken(tokens)).pipe(catchError(refusedAgain(first)))
        : refused(first);

    const renew = (
      renewal: () => Observable<RenewedAccess | undefined>,
      response: HttpErrorResponse,
    ) => run(renewal).pipe(switchMap((tokens) => sendAgain(tokens, response)));

    // The request sent again: not refreshed again, but a renewal it asks
    // for is answered (a refresh may bring a password to change). After a
    // changed access, a guard's 403 means the new access doesn't open it:
    // the session's lostAccess, which keeps the login
    const refusedAgain =
      (first: HttpErrorResponse) =>
      (response: HttpErrorResponse): Observable<HttpEvent<unknown>> => {
        const renewal = renewalOf(response);
        if (renewal) return renew(renewal, response);
        const afterAccessChange =
          session.accessChangedCode !== undefined &&
          codeOf(first.error) === session.accessChangedCode;
        const lost =
          afterAccessChange && refusedByGuard(response)
            ? run(() => session.lostAccess())
            : undefined;
        return lost === undefined ? refused(response) : fail(lost);
      };

    // `sent` is the access token refused with; `first`, what the request got
    // before it went again with a token that had replaced its own
    const recover =
      (sent: string | undefined, first?: HttpErrorResponse) =>
      (response: HttpErrorResponse): Observable<HttpEvent<unknown>> => {
        const renewal = renewalOf(response);
        if (renewal) return renew(renewal, response);
        if (
          response.status !== unauthorized ||
          isAuthRequest ||
          !untracked(session.login.current)
        )
          return first ? refusedAgain(first)(response) : refused(response);
        const replaced = session.login.replaced(sent);
        if (replaced)
          return next(withToken(replaced)).pipe(
            catchError(recover(replaced.accessToken, first ?? response)),
          );
        // The access token expired or is outdated: new tokens, and the
        // request once more. The session itself ended (the refresh refused):
        // a login again, if the app asks for one. The refresh lost: the
        // login stays, and the caller gets why it was, not the 401, which
        // would tell the person they have no access
        return session.login.refresh(sent).pipe(
          catchError((error: unknown) => {
            const lost = lostRefreshes.get(session);
            return lost && lost.error === error
              ? fail(error)
              : run(() => session.loginAgain(request));
          }),
          switchMap((tokens) => sendAgain(tokens, response)),
        );
      };

    return next(request).pipe(
      retries ? retryLost : identity,
      catchError(recover(tokenOf(request))),
    );
  };
