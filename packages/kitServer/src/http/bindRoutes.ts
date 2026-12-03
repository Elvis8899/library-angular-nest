import type {
  AnyRoute,
  Binary,
  RouteCall,
  RouteSent,
} from "@elvis8899/kit-routes";
import type { RateLimitOptions } from "@fastify/rate-limit";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import type { Class } from "../application/container.js";
import { FPF } from "../application/monads.js";
import { UseCaseHandler } from "../application/useCase.js";
import type { UseCaseClass } from "../application/useCases.js";

/** A status Swagger documents for a route beside its domain errors, or
 * `default` for its success. */
export type DocumentedStatus =
  "default" | 200 | 201 | 204 | 400 | 401 | 403 | 404 | 409 | 422 | 429;

/** What Swagger says of a path parameter beyond its name. */
export interface ParamDoc {
  description?: string;
  example?: string;
}

/** A file's bytes, as a route answering them (`content`) gets them from
 * its query: served under its name, to open in the browser (as it is
 * without one, an image a page shows). */
export interface FileContent {
  name?: string;
  mimeType: string;
  body: Buffer;
}

/** What a route's command or query answers: its contract's, or for a
 * file's bytes the file. */
type Answered<R extends AnyRoute> =
  RouteSent<R> extends Binary ? FileContent : RouteSent<R>;

/**
 * A route's use case, as data, and how its call becomes the use case's
 * input (`bind`): registerRoutes builds the input per request and UseCases
 * runs the use case with it; the specs read which use case a route runs.
 */
export interface UseCaseBinding<Call, A> {
  readonly useCase: UseCaseClass<A>;
  readonly input: (call: Call, request: FastifyRequest) => unknown;
}

/** A route running one of several use cases, the one its call chooses
 * (`bindBy`). */
export interface ChosenBinding<Call, A> {
  readonly options: readonly UseCaseBinding<Call, A>[];
  readonly choose: (
    call: Call,
    request: FastifyRequest,
  ) => UseCaseBinding<Call, A>;
}

/** What a binding runs: one use case, or one of several. */
export type RunBinding<Call, A> =
  UseCaseBinding<Call, A> | ChosenBinding<Call, A>;

// A route answering nothing takes any use case: what it answers is for its
// subscribers (AfterCommand), never sent
type RouteRun<R extends AnyRoute> = R["spec"] extends
  { answers: unknown } | { content: unknown }
  ? RunBinding<RouteCall<R>, Answered<R>>
  : RunBinding<RouteCall<R>, unknown>;

// Every key of a type, of each member of a union
type KeysOf<T> = T extends unknown ? keyof T : never;

// What a use case takes, and nothing else: an input built by a binding is
// inferred, not checked as a fresh object, so a field the use case doesn't
// take is refused here, as `run(X, { … })` refused it
type Exactly<T, I> = I extends object
  ? I & Record<Exclude<keyof I, KeysOf<T>>, never>
  : I;

// How a call becomes a use case's input: awaited when it reads something
// first (an upload's form); the request's user is its account (none on a
// public route)
type ToInput<T, I, Call> = (
  call: Call,
  request: FastifyRequest,
) => Exactly<T, I> | Promise<Exactly<T, I>>;

/**
 * A route's use case and its input, typed by the use case and the route,
 * so a use case answering something else, an input it doesn't take or a
 * call the route doesn't carry doesn't compile:
 * `run: bind(UpdateMachine, ({ params: { id }, body }, { user }) => ({ id,
 * machine: body, requesterId: user.sub }))`; `bind(StopReasonsQuery)` for
 * a query taking nothing.
 */
export const bind = <
  S extends z.ZodType,
  A,
  Call,
  I extends z.input<S> = z.input<S>,
>(
  useCase: Class<UseCaseHandler<S, A>>,
  ...[toInput]: undefined extends z.input<S>
    ? [toInput?: ToInput<z.input<S>, I, Call>]
    : [toInput: ToInput<z.input<S>, I, Call>]
): UseCaseBinding<Call, A> => ({
  useCase,
  input: toInput ?? FPF.constUndefined,
});

/**
 * A route running one of several use cases, each bound as `bind` binds
 * one, the one `choose` names for the call (an OP section's Apontamento):
 * `run: bindBy({ furniture: bind(…), product: bind(…) }, ({ params: {
 * section } }) => (isFurnitureRoute(section) ? "furniture" : "product"))`.
 */
export const bindBy = <Call, A, Name extends string>(
  // Each checked against what the route answers, so options answering
  // each its own side of a oneOf fit
  options: Record<Name, UseCaseBinding<Call, NoInfer<A>>>,
  choose: (call: NoInfer<Call>, request: FastifyRequest) => NoInfer<Name>,
): ChosenBinding<Call, A> => ({
  options: Object.values<UseCaseBinding<Call, NoInfer<A>>>(options),
  choose: (call, request) => options[choose(call, request)],
});

/** The use cases a binding may run. */
export const useCasesOf = <Call, A>(
  run: RunBinding<Call, A>,
): readonly UseCaseBinding<Call, A>[] =>
  "options" in run ? run.options : [run];

/**
 * A check a route's request must pass before its use case runs (the
 * token, the access, the section, a binding's own), refusing by throwing:
 * an `HttpError` (`forbidden()`, which logs the frontend out) or a domain
 * error (a coded 403, which doesn't). It gets the bound route, for what
 * its binding says (the app's `BindingOptions`).
 */
export interface RouteCheck {
  check(request: FastifyRequest, bound: BoundRoute): void | Promise<void>;
}

/** A check that needs services: its class, which the container gives. */
export type CheckClass = abstract new (...args: never[]) => RouteCheck;

/**
 * What the app's checks read of a binding besides what this layer knows
 * (who may call it): the app declares its fields by merging into this
 * interface, as it does Fastify's request's `user`:
 *
 *   declare module "@elvis8899/kit-server" {
 *     interface BindingOptions {
 *       access?: AccessRule;
 *     }
 *   }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the app's fields merge into it
export interface BindingOptions {}

/**
 * How a contract route is served: what Swagger says of it, who may call
 * it (the app's own fields, `BindingOptions`), and the command or query its
 * call runs (`bind(X, toInput)`), which UseCases runs. The use case must
 * answer what the route promises and take the input given, so a wrong one
 * doesn't compile.
 */
export interface Binding<R extends AnyRoute> extends BindingOptions {
  summary: string;
  description?: string;
  // Swagger's group, when not the table's
  tag?: string;
  // Without a token, so no account: login and refresh, which
  // routeProtection.e2e-spec.ts lists
  public?: true;
  // Checked after the checks every route passes (`serveApi`'s)
  checks?: readonly (RouteCheck | CheckClass)[];
  // How often a client may call it (login's attempts)
  rateLimit?: RateLimitOptions;
  // Headers sent with its answer (a file's Cache-Control)
  headers?: Readonly<Record<string, string>>;
  // Swagger's text for other statuses
  responses?: Partial<Record<DocumentedStatus, string>>;
  // Swagger's text for path parameters
  params?: Partial<Record<string, ParamDoc>>;
  // Its use case and the input its call gives it (`bind`, `bindBy`)
  run: RouteRun<R>;
}

/** Every route of a contract table, each bound. */
export type Bindings<Routes extends Record<string, AnyRoute>> = {
  [Name in keyof Routes]: Binding<Routes[Name]>;
};

/** A contract route with its binding, as `registerRoutes` serves it and
 * `openApiDocument` documents it. */
export interface BoundRoute {
  // The binding's name in its table (`updateMachine`)
  name: string;
  // Swagger's group
  tag: string;
  route: AnyRoute;
  binding: Binding<AnyRoute>;
}

/**
 * A contract table's routes, each with its binding, as plain data. Every
 * route of the table needs one, so a route the contracts add can't go
 * unserved (a route listing an error code no domain error declares stops
 * the API from starting: its document, `openApiDocument`, refuses it):
 *
 *   export const machineBindings = bindRoutes("Máquinas", machineRoutes, {
 *     updateMachine: {
 *       summary: "Editar uma máquina",
 *       access: areas.machines,
 *       run: bind(UpdateMachine, ({ params: { id }, body }, { user }) => ({
 *         id,
 *         machine: body,
 *         requesterId: user.sub,
 *       })),
 *     },
 *     …
 *   });
 */
export const bindRoutes = <Routes extends Record<string, AnyRoute>>(
  tag: string,
  routes: Routes,
  bindings: Bindings<Routes>,
): BoundRoute[] =>
  Object.entries(routes).map(([name, route]) => {
    const binding = FPF.unsafeCoerce<unknown, Binding<AnyRoute>>(
      bindings[name],
    );
    return { name, tag: binding.tag ?? tag, route, binding };
  });
