import type {
  AnyRoute,
  ApiRoutesOf,
  CallRequestOf,
  ContentPathOf,
  ErrorCode,
  Method,
  PathOf,
  RouteAt,
  RouteErrorCode,
  RouteMap,
  RouteSent,
  RouteSpec,
} from "@elvis8899/kit-routes";
import { z } from "zod";
import { FPF } from "../application/monads.js";
import { extraFields } from "./extraFields.js";

/** A request being built, as an HTTP agent for specs makes one
 * (supertest's `Test` is one): a promise of its answer. */
export interface E2eCall extends PromiseLike<E2eAnswer> {
  set(headers: Record<string, string>): this;
  query(query: Record<string, string>): this;
  send(body: string | object): this;
  field(name: string, value: string): this;
  attach(field: string, file: Buffer, filename: string): this;
  responseType(type: string): this;
}

/** What the API answered: its status, its body (JSON parsed, or a file's
 * bytes) and its headers. */
export interface E2eAnswer {
  status: number;
  body: unknown;
  headers: Record<string, string | undefined>;
}

/** An HTTP agent for specs, over the app's server (supertest's
 * `request(app.server)` is one): the kit takes it as this shape, so it
 * depends on no agent of its own. */
export interface E2eAgent {
  get(url: string): E2eCall;
  post(url: string): E2eCall;
  put(url: string): E2eCall;
  delete(url: string): E2eCall;
}

/** An upload's file: its bytes and the name it's sent under. */
export interface UploadFile {
  name: string;
  bytes: Buffer;
}

/** A file's bytes as a route serves them, with the headers that say what
 * they are. */
export interface FileAnswer {
  type: string;
  disposition?: string;
  bytes: Buffer;
}

/** A refusal: its status, and the code and details a domain error sends,
 * the code one its route lists (a check's 403 or an input-shape 422 has
 * only its status). */
export interface Refusal<Code extends ErrorCode = ErrorCode> {
  status: number;
  code?: Code;
  details?: Record<string, unknown>;
}

/** What the client is given besides the tables and the agent. */
export interface E2eClientOptions {
  /** What the API's paths start with: `/v1/`. */
  prefix?: string;
  /**
   * Told of each answer with fields its contract doesn't have, the call
   * going on, instead of the call failing: while an app upgrades, to list
   * them all in one run of its suite. Left out, as it should be, such an
   * answer fails the call.
   */
  onExtraFields?: (found: string) => void;
}

/** What a call needs beyond its route: headers (a real token's
 * Authorization, a client's address). */
export interface CallOptions {
  headers?: Record<string, string>;
}

// A field the contract lets leave out (a body with `.prefault({})`) is
// optional
type Optional<T> = {
  [Key in keyof T as undefined extends T[Key] ? Key : never]?: T[Key];
} & {
  [Key in keyof T as undefined extends T[Key] ? never : Key]: T[Key];
};

/** What a call to a route sends: its request, an upload's file its bytes
 * and name. */
export type E2eRequest<
  M extends Method,
  P extends string,
  Routes extends RouteMap,
> = Optional<CallRequestOf<RouteAt<M, P, Routes>, UploadFile>>;

// The request may be left out when the route needs nothing in it
type Args<M extends Method, P extends string, Routes extends RouteMap> =
  Partial<E2eRequest<M, P, Routes>> extends E2eRequest<M, P, Routes>
    ? [request?: E2eRequest<M, P, Routes>, options?: CallOptions]
    : [request: E2eRequest<M, P, Routes>, options?: CallOptions];

type Call<M extends Method, Routes extends RouteMap> = <
  P extends PathOf<M, Routes>,
>(
  path: P,
  ...request: Args<M, P, Routes>
) => Promise<RouteSent<RouteAt<M, P, Routes>>>;

type RefusalCall<M extends Method, Routes extends RouteMap> = <
  P extends PathOf<M, Routes, true>,
>(
  path: P,
  ...request: Args<M, P, Routes>
) => Promise<Refusal<RouteErrorCode<RouteAt<M, P, Routes>>>>;

type Download<M extends Method, Routes extends RouteMap> = <
  P extends ContentPathOf<M, Routes>,
>(
  path: P,
  ...request: Args<M, P, Routes>
) => Promise<FileAnswer>;

/** The API's routes as the contracts declare them, called as a frontend's
 * `ApiService` calls them: `api.put("books/:id", { params: { id }, body })`.
 * A call expects its route's status (201 for a create, 204 for a delete,
 * 200 otherwise) and answers the body read with the route's contract,
 * failing with what the API answered otherwise, or on a field the contract
 * doesn't have. */
export interface E2eApi<Routes extends RouteMap> {
  get: Call<"GET", Routes>;
  post: Call<"POST", Routes>;
  put: Call<"PUT", Routes>;
  delete: Call<"DELETE", Routes>;
  /** A file's bytes, from a GET route whose answer is one (`content`),
   * with its type and disposition. */
  download: Download<"GET", Routes>;
  /** A file's bytes made from what's sent, from a POST route whose answer
   * is one. */
  downloadPost: Download<"POST", Routes>;
}

/** The same calls, expecting a refusal (any status from 400): `expect(await
 * refusal.post("books", { body })).toEqual({ status: 409, code:
 * "book.titleTaken" })`, its code typed by the route's `errors`, a file
 * route's too. A body the route's contract can't take (an input-shape 422)
 * goes through the agent, since these are typed. */
export interface E2eRefusal<Routes extends RouteMap> {
  get: RefusalCall<"GET", Routes>;
  post: RefusalCall<"POST", Routes>;
  put: RefusalCall<"PUT", Routes>;
  delete: RefusalCall<"DELETE", Routes>;
}

/** The typed client: its calls, and the same calls expecting a refusal. */
export interface E2eClient<Routes extends RouteMap> {
  api: E2eApi<Routes>;
  refusal: E2eRefusal<Routes>;
}

// What a call holds at run time, whichever its route
interface Sent {
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: string | object;
  upload?: { file: UploadFile } & Record<string, unknown>;
}

// What a refusal's body says, when a domain error sent it
const ErrorBody = z.object({
  code: z.custom<ErrorCode>((code) => typeof code === "string"),
  details: z.record(z.string(), z.unknown()).optional(),
});

// What a file route's answer says it is
const FileHeaders = z.object({
  "content-type": z.string(),
  "content-disposition": z.string().optional(),
});

const verbs = {
  GET: "get",
  POST: "post",
  PUT: "put",
  DELETE: "delete",
} as const;

// The parameters sent as text, as kit-angular's ApiService sends them: one
// left out, null or blank isn't, so the API applies its default; a moment
// goes as its ISO text
const textOf = (values: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values)
      .filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      )
      .map(([name, value]) => [
        name,
        value instanceof Date ? value.toISOString() : String(value),
      ]),
  );

// The answer, read with what the route answers
const answerOf = (answers: RouteSpec["answers"], body: unknown): unknown => {
  if (answers === undefined) return undefined;
  if ("oneOf" in answers) return z.union(answers.oneOf).parse(body);
  if ("parse" in answers) return answers.parse(body);
  return z.array(answers[0]).parse(body);
};

/**
 * The typed client of an API's route tables for its e2e specs, over an
 * HTTP agent: each call names its route by method and path as the
 * frontend's `ApiService` does, sends its parameters, query string, body or
 * upload, and reads the answer with the route's contract, so a spec can't
 * call one route and read another's answer. A field the contract doesn't
 * have fails the call, named by its path: the API sends what a use case
 * answers unfiltered, and Zod drops what it doesn't know, so a password
 * hash added to a user would otherwise go out with no spec noticing.
 * `prefix` is what the API's paths start with (`/v1/`).
 *
 *   const { api, refusal } = e2eClient(apiRouteTables, () => request(app.server), { prefix: "/v1/" });
 *   const book = await api.get("books/:id", { params: { id } });
 *   expect(await refusal.post("books", { body })).toEqual({ status: 409, code: "book.titleTaken" });
 */
export const e2eClient = <
  Tables extends Record<string, Record<string, AnyRoute>>,
>(
  tables: Tables,
  http: () => E2eAgent,
  { prefix = "/", onExtraFields }: E2eClientOptions = {},
): E2eClient<Extract<ApiRoutesOf<Tables>, RouteMap>> => {
  const routes = new Map(
    Object.values(tables)
      .flatMap((table) => Object.values(table))
      .map((route) => [`${route.method} ${route.path}`, route]),
  );
  const base = prefix.replace(/\/$/, "");

  const send = async (
    method: Method,
    path: string,
    { params = {}, query = {}, body, upload }: Sent = {},
    { headers = {} }: CallOptions = {},
    binary = false,
  ) => {
    const route = routes.get(`${method} ${path}`);
    if (!route) throw new Error(`No route ${method} ${path}`);
    const url = `${base}/${path.replace(/:(\w+)/g, (_, name: string) =>
      encodeURIComponent(params[name] ?? ""),
    )}`;
    const call = http()[verbs[method]](url).set(headers).query(textOf(query));
    if (upload) {
      // A multipart form: the fields first, then the file, as the API reads
      const { file, ...fields } = upload;
      for (const [name, value] of Object.entries(textOf(fields)))
        void call.field(name, value);
      void call.attach("file", file.bytes, file.name);
    } else if (body !== undefined) void call.send(body);
    if (binary) void call.responseType("blob");
    const answer = await call;
    return { route, label: `${method} ${url}`, answer };
  };

  // A call as it runs, untyped: E2eApi and E2eRefusal give each method its
  // typed signature, since matching one generic over the method against
  // them is too deep for tsc (TS2589)
  type Untyped<T> = (
    path: string,
    sent?: Sent,
    options?: CallOptions,
  ) => Promise<T>;

  const answered =
    (method: Method): Untyped<unknown> =>
    async (path, sent, options) => {
      const { route, label, answer } = await send(method, path, sent, options);
      const expected = route.spec.status ?? 200;
      if (answer.status !== expected)
        throw new Error(
          `${label} answered ${String(answer.status)}, not ${String(expected)}: ${JSON.stringify(answer.body)}`,
        );
      const { answers } = route.spec;
      const read = answerOf(answers, answer.body);
      const extra =
        answers === undefined ? [] : extraFields(answers, answer.body);
      if (extra.length > 0) {
        const found = `${method} ${path} answers fields its contract doesn't have: ${extra.join(", ")}`;
        if (!onExtraFields) throw new Error(found);
        onExtraFields(found);
      }
      return read;
    };

  const refused =
    (method: Method): Untyped<Refusal> =>
    async (path, sent, options) => {
      const { label, answer } = await send(method, path, sent, options);
      const { status } = answer;
      if (status < 400)
        throw new Error(`${label} answered ${String(status)}, not a refusal`);
      const error = ErrorBody.safeParse(answer.body);
      return error.success ? { status, ...error.data } : { status };
    };

  const download =
    (method: Method): Untyped<FileAnswer> =>
    async (path, sent, options) => {
      const { label, answer } = await send(method, path, sent, options, true);
      if (answer.status !== 200 || !Buffer.isBuffer(answer.body))
        throw new Error(
          `${label} answered ${String(answer.status)}, not 200 with a file: ${String(answer.body)}`,
        );
      const headers = FileHeaders.parse(answer.headers);
      return {
        type: headers["content-type"],
        ...(headers["content-disposition"] && {
          disposition: headers["content-disposition"],
        }),
        bytes: answer.body,
      };
    };

  return {
    api: {
      get: FPF.unsafeCoerce(answered("GET")),
      post: FPF.unsafeCoerce(answered("POST")),
      put: FPF.unsafeCoerce(answered("PUT")),
      delete: FPF.unsafeCoerce(answered("DELETE")),
      download: FPF.unsafeCoerce(download("GET")),
      downloadPost: FPF.unsafeCoerce(download("POST")),
    },
    refusal: {
      get: FPF.unsafeCoerce(refused("GET")),
      post: FPF.unsafeCoerce(refused("POST")),
      put: FPF.unsafeCoerce(refused("PUT")),
      delete: FPF.unsafeCoerce(refused("DELETE")),
    },
  };
};
