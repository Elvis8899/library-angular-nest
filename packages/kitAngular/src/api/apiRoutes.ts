import type {
  AnyRoute,
  ErrorCode,
  Method,
  QueryContract,
  QueryParams,
  RouteAnswer,
  RouteErrorCode,
  RouteRequest,
} from "@elvis8899/kit-routes";
import type { Observable } from "rxjs";
import type { Sendable } from "../utils/queryParams";

/**
 * Where an app names its routes for `ApiService`, once, by declaration
 * merging (kit-routes' `ApiRoutesOf` of its route tables):
 *
 *   declare module "@elvis8899/kit-angular" {
 *     interface ApiRegister {
 *       routes: ApiRoutes;
 *     }
 *   }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merged into
export interface ApiRegister {}

// Routes by "METHOD path"
type RouteMap = Record<string, AnyRoute>;

/** The app's routes by `"METHOD path"`, as it registered them
 * (`ApiRegister`); none until it does. */
export type RegisteredRoutes = ApiRegister extends {
  routes: infer Routes extends RouteMap;
}
  ? Routes
  : Record<never, AnyRoute>;

// The routes whose answer is a file's bytes (`content`)
type IsContent<Route extends AnyRoute> = Route["spec"] extends {
  content: readonly string[];
}
  ? true
  : false;

/** The paths the API has JSON routes for with a method. */
export type PathOf<
  M extends Method,
  Routes extends RouteMap = RegisteredRoutes,
> = {
  [Key in keyof Routes]: IsContent<Routes[Key]> extends true
    ? never
    : Key extends `${M} ${infer Path}`
      ? Path
      : never;
}[keyof Routes];

/** The paths whose answer is a file's bytes with a method: GET's for
 * `download`, POST's for `downloadPost`. */
export type ContentPathOf<
  M extends Method = "GET",
  Routes extends RouteMap = RegisteredRoutes,
> = {
  [Key in keyof Routes]: IsContent<Routes[Key]> extends true
    ? Key extends `${M} ${infer Path}`
      ? Path
      : never
    : never;
}[keyof Routes];

/** The route a method and path name. */
export type RouteAt<
  M extends Method,
  P extends string,
  Routes extends RouteMap = RegisteredRoutes,
> = Routes[`${M} ${P}` & keyof Routes];

/** What a call sends: the route's request, with a query string that may
 * hold null or blank for "no filter", as screens keep it, and an upload's
 * form fields with its file. */
export type CallRequest<R extends AnyRoute> = Omit<
  RouteRequest<R>,
  "query" | "upload"
> &
  (R["spec"] extends { query: infer Query extends QueryContract }
    ? { query?: Sendable<QueryParams<Query>> }
    : unknown) &
  (RouteRequest<R> extends { upload: infer Fields }
    ? { upload: Fields & { file: File } }
    : unknown);

/** What a call needs beyond its route: headers for the interceptors
 * (`noauth` on login and refresh). */
export interface CallOptions {
  headers?: Record<string, string>;
}

type Call<M extends Method, P extends string> = CallRequest<RouteAt<M, P>>;

/** A call's arguments: the request, which may be left out when the route
 * needs nothing in it, and its options. */
export type CallArgs<M extends Method, P extends string> =
  Partial<Call<M, P>> extends Call<M, P>
    ? [request?: Call<M, P>, options?: CallOptions]
    : [request: Call<M, P>, options?: CallOptions];

// Only in types: what an ApiCall carries
declare const refusals: unique symbol;

/**
 * A call's answer, which carries in its type the codes of the domain
 * errors its route answers (the contracts' `errors`), so `detailsOf(error,
 * call, code)` takes only those. `ApiCall<T, "x.y">` is any call that may
 * fail with x.y, among others: a code a parameter, so a call answering more
 * codes still fits. A type only: at run time, the Observable.
 */
export type ApiCall<T, Code extends ErrorCode> = Observable<T> & {
  readonly [refusals]: (code: Code) => void;
};

/** What a call to a route answers. */
export type CallAnswer<M extends Method, P extends string> = ApiCall<
  RouteAnswer<RouteAt<M, P>>,
  RouteErrorCode<RouteAt<M, P>>
>;
