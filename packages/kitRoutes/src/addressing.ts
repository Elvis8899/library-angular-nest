import type { AnyRoute, Method, RouteRequest } from "./routes.js";

// How a client names a route: by its method and path ("PUT books/:id"),
// over an app's routes by "METHOD path" (ApiRoutesOf), whichever the side:
// kit-angular's ApiService over the routes an app registers, kit-server's
// e2e client over its route tables

/** Routes by `"METHOD path"`, as `ApiRoutesOf` gives them. */
export type RouteMap = Record<string, AnyRoute>;

/** Whether a route's answer is a file's bytes (`content`). */
export type IsContent<R extends AnyRoute> = R["spec"] extends {
  content: readonly string[];
}
  ? true
  : false;

/** The paths the routes have with a method: those answering JSON, or
 * those answering a file's bytes too (`Content`, for a refusal, which
 * either may answer). */
export type PathOf<
  M extends Method,
  Routes extends RouteMap,
  Content extends boolean = false,
> = {
  [Key in keyof Routes]: Content extends true
    ? Key extends `${M} ${infer Path}`
      ? Path
      : never
    : IsContent<Routes[Key]> extends true
      ? never
      : Key extends `${M} ${infer Path}`
        ? Path
        : never;
}[keyof Routes];

/** The paths whose answer is a file's bytes (`content`) with a method. */
export type ContentPathOf<M extends Method, Routes extends RouteMap> = {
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
  Routes extends RouteMap,
> = Routes[`${M} ${P}` & keyof Routes];

/** What a call to a route sends, an upload's file given as the client
 * holds one (`FileT`: a browser's `File`, a Node spec's bytes and name):
 * the route's request, with the file beside an upload's form fields. */
export type CallRequestOf<R extends AnyRoute, FileT> = Omit<
  RouteRequest<R>,
  "upload"
> &
  (RouteRequest<R> extends { upload: infer Fields }
    ? { upload: Fields & { file: FileT } }
    : unknown);
