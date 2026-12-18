import { HttpErrorResponse } from "@angular/common/http";
import type { Provider } from "@angular/core";
import {
  ApiService,
  type CallOptions,
  type CallRequest,
  type RegisteredRoutes,
} from "@elvis8899/kit-angular";
import type { RouteAnswer } from "@elvis8899/kit-routes";
import { defer, isObservable, type Observable, of, throwError } from "rxjs";
import { vi } from "vitest";

/** A route by its method and path, as the app registered them
 * (kit-angular's `ApiRegister`): `"PUT books/:id"`. */
export type RouteKey = keyof RegisteredRoutes & string;

type RouteOf<K extends RouteKey> = RegisteredRoutes[K];

// What a route answers in a spec: a file's bytes for a `content` route,
// and anything for a route that answers nothing, since nothing reads it
type AnswerOf<K extends RouteKey> = RouteOf<K>["spec"] extends {
  content: readonly string[];
}
  ? Blob
  : undefined extends RouteAnswer<RouteOf<K>>
    ? unknown
    : RouteAnswer<RouteOf<K>>;

// The routes that answer nothing, whose answer a spec may leave out
type SilentRoute = {
  [K in RouteKey]: undefined extends RouteAnswer<RouteOf<K>> ? K : never;
}[RouteKey];

/** What a call to the route sent. */
export type SentTo<K extends RouteKey> = CallRequest<RouteOf<K>>;

/** A route's answer in a spec: the value, or a function of what the call
 * sent that gives it (or an Observable, to answer later or fail). */
export type Answering<K extends RouteKey> =
  AnswerOf<K> | ((request: SentTo<K>) => AnswerOf<K> | Observable<AnswerOf<K>>);

// A call as the fake receives it, whichever its route
type Handler = (request: object) => Observable<unknown>;

/** The error a failed call answers unless a spec gives its own. */
export const apiError = (status = 500, error: unknown = null) =>
  new HttpErrorResponse({ status, error });

/**
 * kit-angular's `ApiService` for a spec: each route a screen calls answers
 * what the spec says (`api.answer("GET books", [book()])`), every call sent
 * is kept (`api.lastSent("PUT books/:id")`), and a call to a route without
 * an answer throws, naming it. As with `HttpClient`, a call is sent (kept
 * and answered) when it's subscribed to, and once for each subscription: a
 * save nobody subscribes to saves nothing here either. Typed by the routes the app registered
 * (`ApiRegister`), so a misnamed route, a wrong answer or a wrong field in
 * an expected request doesn't compile. `providers: [api.provider]`, and
 * `api.reset()` in `beforeEach` when the spec shares one between its tests.
 */
export class ApiTesting {
  private readonly _handlers = new Map<string, Handler>();
  // The routes answered by a spec's mock (`fn`), which a reset keeps
  private readonly _mocks = new Map<string, Handler>();
  private readonly _calls: {
    route: string;
    request: object;
    options?: CallOptions;
  }[] = [];

  private readonly _fake = {
    get: this._call("GET"),
    post: this._call("POST"),
    put: this._call("PUT"),
    delete: this._call("DELETE"),
    download: this._call("GET"),
    downloadPost: this._call("POST"),
  };

  /** Stands in for `ApiService`. */
  readonly provider: Provider = { provide: ApiService, useValue: this._fake };

  /** The fake itself, typed as the service it stands in for. */
  readonly service = this._fake as unknown as ApiService;

  /** The route answers this from now on. */
  answer<K extends RouteKey>(route: K, answer: Answering<K>): this;
  /** The route, which answers nothing, succeeds from now on. */
  answer(route: SilentRoute): this;
  answer(route: RouteKey, answer?: unknown): this {
    this._handlers.set(route, (request) => {
      const value: unknown =
        typeof answer === "function"
          ? (answer as (request: object) => unknown)(request)
          : answer;
      return isObservable(value) ? value : of(value);
    });
    return this;
  }

  /**
   * A mock that answers the route, for a spec that sets its answers and
   * checks its calls with Vitest's matchers: `list.mockReturnValue(of([]))`,
   * `expect(list).toHaveBeenCalledWith({ query: { available: true } })`.
   * It stays the route's answer after a reset; it answers `answer` when
   * given one, to which a mock reset (`mockReset`) brings it back, and
   * nothing otherwise.
   */
  fn<K extends RouteKey>(
    route: K,
    answer?: (request: SentTo<K>) => Observable<AnswerOf<K>>,
  ) {
    const mock = vi.fn<(request: SentTo<K>) => Observable<AnswerOf<K>>>(answer);
    this._mocks.set(route, (request) => {
      const value: unknown = mock(request as SentTo<K>);
      return isObservable(value) ? value : of(value);
    });
    return mock;
  }

  /** The route fails with this error (a 500 unless given). */
  fail(route: RouteKey, error: unknown = apiError()): this {
    this._handlers.set(route, () => throwError(() => error));
    return this;
  }

  /** What each call to the route sent, in order (those subscribed to). */
  sent<K extends RouteKey>(route: K): SentTo<K>[] {
    return this._calls
      .filter((each) => each.route === route)
      .map(({ request }) => request as SentTo<K>);
  }

  /** What the last call to the route sent, if any. */
  lastSent<K extends RouteKey>(route: K): SentTo<K> | undefined {
    return this.sent(route).at(-1);
  }

  /** The options (headers) the last call to the route passed, if any. */
  lastOptions(route: RouteKey): CallOptions | undefined {
    return this._calls.filter((each) => each.route === route).at(-1)?.options;
  }

  /** Every route called, in order. */
  routes(): string[] {
    return this._calls.map(({ route }) => route);
  }

  /** Forgets the calls; the answers stay. */
  clearCalls(): void {
    this._calls.length = 0;
  }

  /** Forgets the answers and the calls; the mocks stay. */
  reset(): this {
    this._handlers.clear();
    this._calls.length = 0;
    return this;
  }

  // Cold, as HttpClient: nothing is sent until someone subscribes, and each
  // subscription sends again. A route without an answer is the spec's
  // mistake, told at once: as the call's error, the screen would handle it
  private _call(method: string) {
    return (
      path: string,
      request: object = {},
      options?: CallOptions,
    ): Observable<unknown> => {
      const route = `${method} ${path}`;
      this._handlerOf(route);
      return defer(() => {
        this._calls.push({ route, request, options });
        return this._handlerOf(route)(request);
      });
    };
  }

  private _handlerOf(route: string): Handler {
    const handler = this._handlers.get(route) ?? this._mocks.get(route);
    if (!handler) throw new Error(`apiTesting: no answer for ${route}`);
    return handler;
  }
}

/** A fresh `ApiTesting`. */
export const apiTesting = () => new ApiTesting();
