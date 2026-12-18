import type { z } from "zod";
import type { QueryParams, QueryString, Sent } from "./common.js";
import type { ErrorCode } from "./errors.js";

/** The methods the API's routes use. */
export type Method = "GET" | "POST" | "PUT" | "DELETE";

/**
 * What travels on a route besides its path: its query string, its body and
 * its answer (`[X]` for a list of X; `oneOf(X, Y)` for either, as a
 * route's parameter decides, for a body too), and its status when a create
 * answers 201 or a delete 204 (200 otherwise). A route without `answers`
 * answers nothing. `upload` is a multipart form instead of a body: its
 * contract's fields, then its `file`; `content` lists the media types of an
 * answer that is a file's bytes. `params` gives the values a path parameter
 * takes, where they're a few (`{ kind: bookKinds }`). `errors` lists the
 * codes of the domain errors it answers, a pair adding when one happens and
 * what its details hold (`["book.taken", "details.title"]`), for the API's
 * documentation; a client reads only its route's (`RouteErrorCode`).
 */
export interface RouteSpec {
  params?: Readonly<Record<string, readonly string[]>>;
  query?: z.ZodObject;
  body?: z.ZodType | OneOf;
  upload?: z.ZodObject;
  answers?: z.ZodType | readonly [z.ZodType] | OneOf;
  content?: readonly string[];
  status?: 200 | 201 | 204;
  errors?: readonly RouteError[];
}

/** A domain error a route answers: its code, or its code and when. */
export type RouteError = ErrorCode | readonly [ErrorCode, string];

/** A route's answer that is a file's bytes, not JSON (`content`): a
 * browser reads it as a Blob, the server streams it. */
export interface Binary {
  readonly binary: true;
}

/** Either of some contracts, as a route's parameter decides. */
export interface OneOf<
  Schemas extends readonly z.ZodType[] = readonly z.ZodType[],
> {
  oneOf: Schemas;
}

/** A body or answer that is one of the contracts: `oneOf(Book,
 * Magazine)`. */
export const oneOf = <const Schemas extends readonly z.ZodType[]>(
  ...schemas: Schemas
): OneOf<Schemas> => ({ oneOf: schemas });

/** One of the API's routes: its method, its path under the API's prefix
 * (`:id` for a parameter) and what travels on it. */
export interface Route<
  M extends Method = Method,
  P extends string = string,
  S extends RouteSpec = RouteSpec,
> {
  method: M;
  path: P;
  spec: S;
}

/** Any route, for code that takes each of them. */
export type AnyRoute = Route;

const routeOf =
  <M extends Method>(method: M) =>
  <P extends string, const S extends RouteSpec>(
    path: P,
    spec: S,
  ): Route<M, P, S> => ({ method, path, spec });

/**
 * Declares a route once, for the server that serves it and the client that
 * calls it: `route.put("books/:id", { body: BookRequest })`.
 */
export const route = {
  get: routeOf("GET"),
  post: routeOf("POST"),
  put: routeOf("PUT"),
  delete: routeOf("DELETE"),
};

// The parameters a path names: "books/:id/copies/:copyId" names id and
// copyId
type ParamNames<P extends string> =
  P extends `${string}:${infer Name}/${infer Rest}`
    ? Name | ParamNames<Rest>
    : P extends `${string}:${infer Name}`
      ? Name
      : never;

/** A path's parameters, each a string, or one of the values `Values`
 * gives it. */
export type PathParams<
  P extends string,
  Values extends Partial<Record<string, readonly string[]>> = object,
> = {
  [Key in ParamNames<P>]: Values[Key] extends readonly (infer Value)[]
    ? Value
    : string;
};

// The values a route's path parameters take, where it names them
type ParamValues<R extends Route> = R["spec"] extends {
  params: infer Values extends Partial<Record<string, readonly string[]>>;
}
  ? Values
  : object;

// What a route answers, read with the side's view of a schema
type Answer<S extends RouteSpec, Read extends "input" | "output"> = S extends {
  content: readonly string[];
}
  ? Binary
  : S extends {
        answers: readonly [infer Item extends z.ZodType];
      }
    ? Wire<Item, Read>[]
    : S extends { answers: infer One extends z.ZodType | OneOf }
      ? Wire<One, Read>
      : void;

// A schema's side of the wire, each of them for a oneOf
type Wire<Schema, Read> =
  Schema extends OneOf<infer Schemas>
    ? Wire<Schemas[number], Read>
    : Schema extends z.ZodType
      ? Read extends "input"
        ? z.input<Schema>
        : Sent<Schema>
      : never;

/** What a route's answer is on the wire, as a client receives it. */
export type RouteAnswer<R extends Route> = Answer<R["spec"], "input">;

/** What the server's handler for a route returns, before JSON writes its
 * dates. */
export type RouteSent<R extends Route> = Answer<R["spec"], "output">;

/** What a call to a route sends: the path's parameters, the query string
 * and the body, each only where the route has one; a body its contract lets
 * leave out (`X.optional()`, `.prefault({})`) may be left out. */
export type RouteRequest<R extends Route> = Flat<
  ([ParamNames<R["path"]>] extends [never]
    ? unknown
    : { params: PathParams<R["path"], ParamValues<R>> }) &
    (R["spec"] extends { query: infer Query extends z.ZodObject }
      ? { query?: QueryParams<Query> }
      : unknown) &
    (R["spec"] extends { body: infer Body extends z.ZodType | OneOf }
      ? undefined extends Wire<Body, "input">
        ? { body?: Wire<Body, "input"> }
        : { body: Wire<Body, "input"> }
      : unknown) &
    (R["spec"] extends { upload: infer Form extends z.ZodObject }
      ? { upload: Omit<z.input<Form>, "file"> }
      : unknown)
>;

/** What the server's binding for a route receives: the path's
 * parameters (each a string, whatever values the route names: the URL can
 * carry any, and the guards and handlers check them), the query string as
 * text and the body before its contract reads it, each only where the
 * route has one. */
export type RouteCall<R extends Route> = Flat<
  ([ParamNames<R["path"]>] extends [never]
    ? unknown
    : { params: PathParams<R["path"]> }) &
    (R["spec"] extends { query: infer Query extends z.ZodObject }
      ? { query: QueryString<Query> }
      : unknown) &
    (R["spec"] extends { body: infer Body extends z.ZodType | OneOf }
      ? { body: Wire<Body, "input"> }
      : unknown)
>;

/** The codes of the domain errors a route answers (its `errors`), or any
 * of some routes'. */
export type RouteErrorCode<R extends Route> = R extends {
  spec: { errors: readonly (infer Entry)[] };
}
  ? Entry extends readonly [infer Code extends ErrorCode, string]
    ? Code
    : Extract<Entry, ErrorCode>
  : never;

type Flat<T> = { [Key in keyof T]: T[Key] };

/** A module's routes by `"METHOD path"`, for a client that names a route
 * by what it calls. */
export type RouteTable<Routes extends Record<string, Route>> = {
  [
    Key in keyof Routes as `${Routes[Key]["method"]} ${Routes[Key]["path"]}`
  ]: Routes[Key];
};

/** Every route of some modules' tables (`{ book: bookRoutes, … }`) by
 * `"METHOD path"`, joined into one: what a client calls. */
export type ApiRoutesOf<Tables extends Record<string, Record<string, Route>>> =
  UnionToIntersection<
    { [Module in keyof Tables]: RouteTable<Tables[Module]> }[keyof Tables]
  >;

// A union's members, joined into one
type UnionToIntersection<U> = (
  U extends unknown ? (union: U) => void : never
) extends (intersection: infer I) => void
  ? I
  : never;
