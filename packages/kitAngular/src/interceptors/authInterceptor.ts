import type {
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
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

/** The reads (GET) in flight, by URL, for `authInterceptor`: one per
 * injector, so neither two apps nor two specs share them. */
@Injectable({ providedIn: "root" })
export class ReadsInFlight {
  private readonly _reads = new Map<string, Observable<HttpEvent<unknown>>>();

  /** The read in flight at the URL, or this one, sent and kept until it
   * ends. */
  shared(
    url: string,
    send: () => Observable<HttpEvent<unknown>>,
  ): Observable<HttpEvent<unknown>> {
    const ongoing = this._reads.get(url);
    if (ongoing) return ongoing;
    const read = send().pipe(
      finalize(() => this._reads.delete(url)),
      share(),
    );
    this._reads.set(url, read);
    return read;
  }
}

/**
 * Sends the token and the language with each request, but one with a
 * `noauth` header (login and refresh), which goes as it is. A read (GET)
 * of the same URL as one in flight shares that one instead of going again,
 * so two screens loading the same record at once both get its answer. A
 * write always goes: one at a time is the screen's (`injectSaving`).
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

    const send = () => next(request.clone({ setHeaders: headers }));
    return request.method === "GET"
      ? inject(ReadsInFlight).shared(request.urlWithParams, send)
      : send();
  };
