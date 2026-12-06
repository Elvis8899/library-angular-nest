import type { AnyRoute } from "@elvis8899/kit-routes";
import { type AppModule, joinModules } from "../application/appModule.js";
import { runNameOf } from "../application/useCase.js";
import type { UseCaseRun } from "../application/useCaseObserver.js";
import { useCasesOf } from "../http/bindRoutes.js";
import { documentedCodes } from "../http/documentedErrors.js";
import { checkedRequest } from "./routeChecks.js";
import type { RunCheck } from "./runChecks.js";
import { type RoutesRead, testingState } from "./state.js";

/** A literal a route's binding puts in its input (`action: "finish"`): the
 * path to it and its value, `presentLiteral` for what the request gave
 * (`holder: { billId: id }`: a billId, whatever it is). */
export type Literal = readonly [path: string, value: string | number | boolean];

/** A route's use case, as the checks know it: the binding's name, the use
 * case's run name (a query's without "Query"), the literals the binding
 * puts in its input, and the codes the route documents. */
export interface RouteUseCase {
  route: string;
  useCase: string;
  literals: readonly Literal[];
  documented: ReadonlySet<string>;
}

/** How the checks call a binding with a request standing for any. */
export interface StandInOptions {
  /**
   * The user the app's checks set on a request, its fields from the text
   * given, which stands for any value: `(any) => ({ sub: any, email: any,
   * role: any })`. `{ sub }` by default; a field a binding reads as a list
   * is one (`permissions: []`).
   */
  user?: (standIn: string) => object;
}

// What a request holds, standing for any: its path's parameters, who asks
// and an upload's file name are this text, which no literal holds; its
// query and body are empty
const standIn = "\u0000standIn";

/** The value of a literal the request gave: any value but none. */
export const presentLiteral = "\u0000present";

const standInCall = (route: AnyRoute) => ({
  params: Object.fromEntries(
    [...route.path.matchAll(/:(\w+)/g)].map(([, name]): [string, string] => [
      String(name),
      standIn,
    ]),
  ),
  query: {},
  body: {},
});

// An upload's form too (`readUpload`): one empty file, named with the
// stand-in
const standInRequest = (user: (standIn: string) => object) =>
  Object.assign(checkedRequest({ user: user(standIn) }), {
    file: () =>
      Promise.resolve({
        fields: {},
        filename: standIn,
        toBuffer: () => Promise.resolve(Buffer.alloc(0)),
        file: { truncated: false },
      }),
  });

// The literals in an input: its strings, numbers and booleans, by path,
// and where it holds what the stand-in request gave
const literalsOf = (value: unknown, path = ""): Literal[] => {
  if (typeof value === "string")
    return [[path, value.includes(standIn) ? presentLiteral : value]];
  if (typeof value === "number" || typeof value === "boolean")
    return [[path, value]];
  if (typeof value !== "object" || value === null || path.split(".").length > 4)
    return [];
  return Object.entries(value).flatMap(([key, field]) =>
    literalsOf(field, path ? `${path}.${key}` : key),
  );
};

// The literals a binding puts in its use case's input, from the stand-in
// request: none when it can't build its input from it
const literalsOfInput = async (
  input: (call: never, request: never) => unknown,
  route: AnyRoute,
  request: object,
): Promise<Literal[]> => {
  try {
    return literalsOf(
      await Reflect.apply(input, undefined, [standInCall(route), request]),
    );
  } catch {
    return [];
  }
};

// The value at a path of a run's input
const valueAt = (input: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        typeof value === "object" && value !== null
          ? (Object.entries(value).find(([field]) => field === key) ?? [])[1]
          : undefined,
      input,
    );

/**
 * Every route of the modules' tables, once per use case its binding may
 * run (`bindBy`'s every option), with the literals its binding puts in the
 * use case's input when called with a request standing for any (an
 * upload's included).
 */
export const routeUseCases = async (
  modules: readonly AppModule[],
  { user = (id) => ({ sub: id }) }: StandInOptions = {},
): Promise<RouteUseCase[]> => {
  const request = standInRequest(user);
  return Promise.all(
    joinModules(modules).routes.flatMap(({ name, route, binding }) =>
      useCasesOf(binding.run).map(async ({ useCase, input }) => ({
        route: name,
        useCase: runNameOf(useCase),
        literals: await literalsOfInput(input, route, request),
        documented: documentedCodes(route),
      })),
    ),
  );
};

const byUseCaseOf = (
  routes: readonly RouteUseCase[],
): ReadonlyMap<string, readonly RouteUseCase[]> => {
  const byUseCase = new Map<string, RouteUseCase[]>();
  for (const route of routes)
    byUseCase.set(route.useCase, [
      ...(byUseCase.get(route.useCase) ?? []),
      route,
    ]);
  return byUseCase;
};

// The literal holds when the input has its value (any, for a present one)
const holds =
  (input: unknown) =>
  ([path, value]: Literal): boolean =>
    value === presentLiteral
      ? valueAt(input, path) !== undefined
      : valueAt(input, path) === value;

/**
 * A use case that fails with a domain error must fail with one its route
 * documents in its contract's `errors`, or the OpenAPI document (and so a
 * client's authors) don't know the route answers it. Every refusal runs in
 * some spec when the coverage is complete, so a missing one fails there.
 * The run's route is the one whose binding's literals its input holds (a
 * status the binding sets), so a use case several routes run is checked
 * against its own; when the input holds none of theirs (a spec built it
 * otherwise), against any of them. A use case no route runs (a
 * subscriber's) isn't checked, nor an unknown error.
 *
 * Its `ready()` reads the routes, once per worker for these modules (the
 * first call's `user` holds for the others).
 */
export const routeErrorCheck = (
  modules: readonly AppModule[],
  options: StandInOptions = {},
): RunCheck => {
  const { routes } = testingState();
  return {
    title: "a refusal its route doesn't document",
    ready: async () => {
      const known = routes.get(modules);
      if (known) return known.loading;
      const read: RoutesRead = {
        loading: routeUseCases(modules, options).then((each) => {
          read.byUseCase = byUseCaseOf(each);
        }),
      };
      routes.set(modules, read);
      return read.loading;
    },
    check: ({ name, failedWith, input }: UseCaseRun) => {
      if (failedWith === undefined || failedWith === "unknown") return [];
      const byUseCase = routes.get(modules)?.byUseCase;
      if (!byUseCase)
        return [
          `${name} failed with ${failedWith} before the routes were read (await the checks' ready() first)`,
        ];
      const ofUseCase = byUseCase.get(name) ?? [];
      const own = ofUseCase.filter(({ literals }) =>
        literals.every(holds(input)),
      );
      const missing =
        own.length > 0
          ? own.filter(({ documented }) => !documented.has(failedWith))
          : ofUseCase.some(({ documented }) => documented.has(failedWith))
            ? []
            : ofUseCase;
      return missing.length > 0
        ? [
            `${missing.map(({ route }) => route).join(" or ")} (${name}): ${failedWith}`,
          ]
        : [];
    },
  };
};
