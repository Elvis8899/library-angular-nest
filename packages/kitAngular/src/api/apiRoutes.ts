import type {
  AnyRoute,
  CallRequestOf,
  ErrorCode,
  Method,
  QueryContract,
  QueryParams,
  RouteAnswer,
  RouteAt as RouteAtOf,
  ContentPathOf as RouteContentPathOf,
  RouteErrorCode,
  RouteMap,
  PathOf as RoutePathOf,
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

/** The app's routes by `"METHOD path"`, as it registered them
 * (`ApiRegister`); none until it does. */
export type RegisteredRoutes = ApiRegister extends {
  routes: infer Routes extends RouteMap;
}
  ? Routes
  : Record<never, AnyRoute>;

/** The paths the API has JSON routes for with a method (kit-routes'
 * `PathOf`, over the registered routes). */
export type PathOf<
  M extends Method,
  Routes extends RouteMap = RegisteredRoutes,
> = RoutePathOf<M, Routes>;

/** The paths whose answer is a file's bytes with a method: GET's for
 * `download`, POST's for `downloadPost` (kit-routes' `ContentPathOf`, over
 * the registered routes). */
export type ContentPathOf<
  M extends Method = "GET",
  Routes extends RouteMap = RegisteredRoutes,
> = RouteContentPathOf<M, Routes>;

/** The route a method and path name (kit-routes' `RouteAt`, over the
 * registered routes). */
export type RouteAt<
  M extends Method,
  P extends string,
  Routes extends RouteMap = RegisteredRoutes,
> = RouteAtOf<M, P, Routes>;

/** What a call sends: the route's request (kit-routes' `CallRequestOf`,
 * an upload's file a browser's `File`), with a query string that may hold
 * null or blank for "no filter", as screens keep it. */
export type CallRequest<R extends AnyRoute> = Omit<
  CallRequestOf<R, File>,
  "query"
> &
  (R["spec"] extends { query: infer Query extends QueryContract }
    ? { query?: Sendable<QueryParams<Query>> }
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
