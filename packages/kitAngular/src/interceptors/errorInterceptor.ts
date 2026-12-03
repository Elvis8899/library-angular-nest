import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
  HttpStatusCode,
} from "@angular/common/http";
import { inject, Injector, runInInjectionContext } from "@angular/core";
import {
  catchError,
  identity,
  MonoTypeOperatorFunction,
  Observable,
  retry,
  switchMap,
  throwError,
  timer,
} from "rxjs";
import { Logger } from "../utils/logger";

const log = new Logger("ErrorInterceptor");

/** An API error's body, as `errorOf` gets it: JSON with a `message`. */
export type ApiErrorBodyOf = { message: unknown; code?: unknown } & object;

/** What `errorInterceptor` does with the app's session and texts. Each
 * function runs in the interceptor's injection context, so it can
 * `inject`. */
export interface ErrorInterceptorOptions {
  /** New tokens after a 401, the refresh's answer; null when the session
   * has none to refresh with. */
  refresh: () => Observable<{ accessToken: string }> | null;
  /** The session ended (a 401 no refresh fixed, or a 403 without a code, a
   * guard's): forget the login and go to the login page. */
  endSession: () => void;
  /** What a failed request's caller gets for an API error (JSON with a
   * `message`): its text in the screen's language, say (`inLanguage`). The
   * body as it came when left out. */
  errorOf?: (body: ApiErrorBodyOf) => unknown;
  /** What a failed request's caller gets for an answer that isn't the
   * API's JSON: a proxy's page (nginx's 502 while the API restarts), plain
   * text or nothing. */
  unknownError: () => unknown;
  /** The requests whose 401 is no expired token, which neither refresh nor
   * end the session: by default those to `…/login` and `…/refresh`. */
  isAuthRequest?: (request: HttpRequest<unknown>) => boolean;
  /** Whether a read lost on the way is tried again before it fails (true
   * by default). */
  retryReads?: boolean;
}

const defaultIsAuthRequest = (request: HttpRequest<unknown>): boolean =>
  /\/(login|refresh)$/.test(request.url);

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
/** How often a read with no answer is tried again. */
export const readRetries = 2;
/** How often a read the API's proxy refused while it restarts is tried
 * again. */
export const restartRetries = 5;
/** The wait before the nth try again: n times this. */
export const retryDelayMs = 1000;
const triesAgain = (error: HttpErrorResponse, attempt: number): boolean =>
  restarting.has(error.status) ||
  (error.status === 0 && attempt <= readRetries);
const retryLostReads = (
  request: HttpRequest<unknown>,
): MonoTypeOperatorFunction<HttpEvent<unknown>> =>
  request.method === "GET"
    ? retry({
        count: restartRetries,
        delay: (error: HttpErrorResponse, attempt) =>
          triesAgain(error, attempt)
            ? timer(attempt * retryDelayMs)
            : throwError(() => error),
      })
    : identity;

// The code of an API error's body (user.emailTaken), if it has one
const codeOf = (body: unknown): string | undefined =>
  typeof body === "object" &&
  body !== null &&
  "code" in body &&
  typeof body.code === "string"
    ? body.code
    : undefined;

// A 401, or a guard's 403 (the role can't open the route). A 403 with a code
// is a domain refusal: shown like other API errors
const endsSession = (response: HttpErrorResponse): boolean =>
  response.status === unauthorized ||
  (response.status === forbidden && codeOf(response.error) === undefined);

const isApiError = (body: unknown): body is ApiErrorBodyOf =>
  typeof body === "object" && body !== null && "message" in body;

/**
 * The API's errors, for every request: a read lost on the way tried again;
 * on a 401, new tokens (`refresh`) and the request once more with them; a
 * 401 no refresh fixed, or a guard's 403 (no code), ends the session
 * (`endSession`), but on login and refresh, whose callers decide; and the
 * caller gets the API's error as `errorOf` gives it, or `unknownError()`
 * for an answer that isn't the API's.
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
    const isAuthRequest = (options.isAuthRequest ?? defaultIsAuthRequest)(
      request,
    );

    const handleError = (errorResponse: HttpErrorResponse) => {
      if (endsSession(errorResponse) && !isAuthRequest) run(options.endSession);
      const body: unknown = errorResponse.error;
      const { errorOf } = options;
      const error = !isApiError(body)
        ? run(options.unknownError)
        : errorOf
          ? run(() => errorOf(body))
          : body;
      log.error("Request error", error, request.urlWithParams, request.method);
      return throwError(() => error);
    };

    return next(request).pipe(
      options.retryReads === false ? identity : retryLostReads(request),
      catchError((errorResponse: HttpErrorResponse) => {
        const refreshed =
          errorResponse.status === unauthorized && !isAuthRequest
            ? run(options.refresh)
            : null;
        if (!refreshed) return handleError(errorResponse);
        // Access token expired: get new tokens and retry the request once
        return refreshed.pipe(
          catchError(() => handleError(errorResponse)),
          switchMap((credentials) =>
            next(
              request.clone({
                setHeaders: {
                  Authorization: `Bearer ${credentials.accessToken}`,
                },
              }),
            ).pipe(catchError(handleError)),
          ),
        );
      }),
    );
  };
