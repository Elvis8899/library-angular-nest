import {
  HttpEventType,
  type HttpEvent,
  type HttpHandlerFn,
  type HttpInterceptorFn,
  type HttpRequest,
} from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { finalize, Observable, share, tap } from "rxjs";

/** What `authInterceptor` adds to the API's requests. Each function runs in
 * the interceptor's injection context, so it can `inject`. */
export interface AuthInterceptorOptions {
  /** The access token to send as `Authorization: Bearer`, if any. */
  accessToken: () => string | null | undefined;
  /** The screen's language, sent (its first two letters) as
   * `Accept-Language`, `Content-Language` and `lang`; none when left out. */
  language?: () => string | null | undefined;
}

/**
 * How long after it was sent a read in flight is shared, in ms: the time a
 * page takes to ask for all it shows, so the parts that open together send
 * one request. Asked for later, it goes again: the one in flight may have
 * read before the change the reload is for. Shorter than an app waits for a
 * live update to settle before it reloads (the seed's `changeSettleMs`,
 * 500), so such a reload never gets a read sent before the change was heard.
 */
export const sharedReadMs = 250;

interface ReadInFlight {
  sentAt: number;
  answer: Observable<HttpEvent<unknown>>;
}

/** The reads (GET) in flight, by URL, for `authInterceptor`: one per
 * injector, so neither two apps nor two specs share them. */
@Injectable({ providedIn: "root" })
export class ReadsInFlight {
  private readonly _reads = new Map<string, ReadInFlight>();

  /** The read in flight at the URL, when it was sent less than
   * `sharedReadMs` ago and nothing was written since; or this one, sent and
   * kept until it ends. */
  shared(
    url: string,
    send: () => Observable<HttpEvent<unknown>>,
  ): Observable<HttpEvent<unknown>> {
    const now = performance.now();
    const ongoing = this._reads.get(url);
    if (ongoing && now - ongoing.sentAt < sharedReadMs) return ongoing.answer;
    const read: ReadInFlight = {
      sentAt: now,
      answer: send().pipe(
        finalize(() => {
          // A newer one may have taken its place
          if (this._reads.get(url) === read) this._reads.delete(url);
        }),
        share(),
      ),
    };
    this._reads.set(url, read);
    return read.answer;
  }

  /** Something was written: the reads in flight, which may have read before
   * it, still answer who asked for them, but nobody else. */
  written(): void {
    this._reads.clear();
  }
}

/**
 * Sends the token and the language with each request, but one with a
 * `noauth` header (login and refresh), which goes as it is. A read (GET)
 * of the same URL as one just sent (`sharedReadMs`) and still in flight
 * shares that one instead of going again, so the parts of a page loading
 * the same record at once both get its answer. A read asked for later, or
 * after a write ended, goes again: it may be a reload, which an older read
 * would answer with what was there before the change. A write always goes:
 * one at a time is the screen's (`injectSaving`).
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
    const reads = inject(ReadsInFlight);
    if (request.method === "GET")
      return reads.shared(request.urlWithParams, send);
    // Before the caller hears, who reloads at once. A failed one too: it may
    // have been saved and its answer lost
    return send().pipe(
      tap({
        next: (event) => {
          if (event.type === HttpEventType.Response) reads.written();
        },
        error: () => {
          reads.written();
        },
      }),
    );
  };
