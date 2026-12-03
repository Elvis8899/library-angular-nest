import type {
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from "@angular/common/http";
import { finalize, Observable, share } from "rxjs";

/** What `authInterceptor` adds to the API's requests. Each function runs in
 * the interceptor's injection context, so it can `inject`. */
export interface AuthInterceptorOptions {
  /** The access token to send as `Authorization: Bearer`, if any. */
  accessToken: () => string | null | undefined;
  /** The screen's language, sent (its first two letters) as
   * `Accept-Language`, `Content-Language` and `lang`; none when left out. */
  language?: () => string | null | undefined;
}

// Requests in flight, by method and URL: shared by every app's interceptor
const ongoingRequests = new Map<string, Observable<HttpEvent<unknown>>>();

const requestKey = (request: HttpRequest<unknown>): string =>
  `${request.method} ${request.urlWithParams}`;

/**
 * Sends the token and the language with each request, but one with a
 * `noauth` header (login and refresh), which goes as it is. A request with
 * the same method and URL as one in flight shares that one instead of going
 * again: a double click sends one write, and two screens reloading the same
 * record at once both get its answer.
 *
 *   withInterceptors([authInterceptor({ accessToken: () => inject(Credentials).token })])
 */
export const authInterceptor =
  (options: AuthInterceptorOptions): HttpInterceptorFn =>
  (
    request: HttpRequest<unknown>,
    next: HttpHandlerFn,
  ): Observable<HttpEvent<unknown>> => {
    if (request.headers.get("noauth")) return next(request);

    const headers: Record<string, string> = {};
    const language = options.language?.()?.substring(0, 2);
    if (language) {
      headers["Accept-Language"] = language;
      headers["Content-Language"] = language;
      headers["lang"] = language;
    }
    const accessToken = options.accessToken();
    if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

    const key = requestKey(request);
    const ongoing = ongoingRequests.get(key);
    if (ongoing) return ongoing;

    const shared = next(request.clone({ setHeaders: headers })).pipe(
      finalize(() => ongoingRequests.delete(key)),
      share(),
    );
    ongoingRequests.set(key, shared);
    return shared;
  };
