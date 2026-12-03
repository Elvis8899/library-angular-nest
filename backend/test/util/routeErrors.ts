import {
  documentedCodes,
  FPF,
  joinModules,
  runNameOf,
  UseCaseRun,
  useCasesOf,
} from "@elvis8899/kit-server";
import { AnyRoute } from "@library/contracts";
import { appModules } from "@src/app.modules";

/** A literal a route's binding puts in its input (`action: "finish"`):
 * the path to it and its value. */
type Literal = readonly [path: string, value: string | number | boolean];

/** A route as the check knows it: its binding's name, the literals its
 * binding puts in its input, and the codes it documents. */
interface DocumentedRoute {
  route: string;
  literals: readonly Literal[];
  documented: ReadonlySet<string>;
}

// What a request holds, standing for any: its path's parameters and who
// asks are this text, which no literal holds; its query and body are empty
const standIn = "\u0000standIn";

const standInCall = (route: AnyRoute) => ({
  params: Object.fromEntries(
    [...route.path.matchAll(/:(\w+)/g)].map(
      ([, name = ""]): [string, string] => [name, standIn],
    ),
  ),
  query: {},
  body: {},
});

const standInRequest = FPF.unsafeCoerce({
  user: { sub: standIn, email: standIn, role: standIn },
});

// The literals in an input: its strings, numbers and booleans, by path,
// but for what the stand-in request gave
const literalsOf = (value: unknown, path = ""): Literal[] => {
  if (typeof value === "string")
    return value.includes(standIn) ? [] : [[path, value]];
  if (typeof value === "number" || typeof value === "boolean")
    return [[path, value]];
  if (typeof value !== "object" || value === null || path.split(".").length > 4)
    return [];
  return Object.entries(value).flatMap(([key, field]) =>
    literalsOf(field, path ? `${path}.${key}` : key),
  );
};

// The literals a binding puts in its use case's input, from the stand-in
// request: none when it can't build its input from it (an upload's form)
const literalsOfInput = async (
  input: (call: never, request: never) => unknown,
  route: AnyRoute,
): Promise<Literal[]> => {
  try {
    return literalsOf(
      await Reflect.apply(input, undefined, [
        standInCall(route),
        standInRequest,
      ]),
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

/** Every route of every module's table, once per use case its binding
 * runs (by the name it runs under: a query's without "Query"), with the
 * literals its binding puts in its input. */
export const loadRoutes = async (): Promise<
  (DocumentedRoute & { useCase: string })[]
> =>
  Promise.all(
    joinModules(appModules).routes.flatMap(({ name, route, binding }) =>
      useCasesOf(binding.run).map(async ({ useCase, input }) => ({
        route: name,
        useCase: runNameOf(useCase),
        literals: await literalsOfInput(input, route),
        documented: documentedCodes(route),
      })),
    ),
  );

// What the check keeps, once per worker. Vitest runs a setup file again
// before each spec file (isolate: false), as a new module, while the
// harnesses keep the instance they first imported: on globalThis, every
// instance reads and writes the same
interface RouteErrorState {
  // The routes by the use case their bindings run
  routesByUseCase: ReadonlyMap<string, DocumentedRoute[]>;
  loading: Promise<void>;
  // The refusals of the current test that a route of their use case leaves
  // out
  undocumented: string[];
}

declare global {
  var routeErrorState: RouteErrorState | undefined;
}

const routesByUseCaseOf = (
  routes: Awaited<ReturnType<typeof loadRoutes>>,
): ReadonlyMap<string, DocumentedRoute[]> => {
  const byUseCase = new Map<string, DocumentedRoute[]>();
  for (const { useCase, ...route } of routes)
    byUseCase.set(useCase, [...(byUseCase.get(useCase) ?? []), route]);
  return byUseCase;
};

const stateOf = (): RouteErrorState => {
  if (globalThis.routeErrorState) return globalThis.routeErrorState;
  const state: RouteErrorState = {
    routesByUseCase: new Map(),
    loading: loadRoutes().then((routes) => {
      state.routesByUseCase = routesByUseCaseOf(routes);
    }),
    undocumented: [],
  };
  globalThis.routeErrorState = state;
  return state;
};

beforeAll(async () => {
  await stateOf().loading;
});

/**
 * A use case that fails with a domain error must fail with one its route
 * documents in its `errors`, or Swagger (and so the frontend's authors)
 * don't know the route answers it. Every refusal runs in some spec
 * (coverage is 100%), so a missing one fails there, after the test (setup
 * file; UseCaseChecks calls it). The run's route is the one whose binding's
 * literals its input holds (a status the binding sets), so a use
 * case several routes run is checked against its own; when the input
 * holds none of theirs (a spec built it otherwise), against any of them. A
 * use case no route builds (a subscriber's) isn't checked.
 */
export const routeErrorCheck = ({
  name,
  failedWith,
  input,
}: UseCaseRun): void => {
  if (failedWith === undefined || failedWith === "unknown") return;
  const state = stateOf();
  const routes = state.routesByUseCase.get(name) ?? [];
  const own = routes.filter(({ literals }) =>
    literals.every(([path, value]) => valueAt(input, path) === value),
  );
  const missing =
    own.length > 0
      ? own.filter(({ documented }) => !documented.has(failedWith))
      : routes.some(({ documented }) => documented.has(failedWith))
        ? []
        : routes;
  if (missing.length > 0)
    state.undocumented.push(
      `${missing.map(({ route }) => route).join(" or ")} (${name}): ${failedWith}`,
    );
};

afterEach(() => {
  expect(
    [...new Set(stateOf().undocumented.splice(0))],
    "refusals the routes' errors don't document",
  ).toEqual([]);
});
