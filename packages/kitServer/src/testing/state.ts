import { FPF } from "../application/monads.js";
import type { RouteUseCase } from "./routeErrors.js";

/** A module list's routes, by the use case each runs, once read. */
export interface RoutesRead {
  loading: Promise<void>;
  byUseCase?: ReadonlyMap<string, readonly RouteUseCase[]>;
}

/** What the checks keep while a test runner's worker lives. */
export interface TestingState {
  // The failures of the current test, which `RunChecks.failures()` takes
  failures: string[];
  // `routeErrorCheck`'s modules' routes, read once each
  routes: WeakMap<object, RoutesRead>;
}

const key = Symbol.for("@elvis8899/kit-server/testing");

/**
 * The checks' state, on globalThis: a runner may load a spec's setup file
 * again before each spec file, as a new module (Vitest with `isolate:
 * false`), while the harnesses keep the instances they first imported, so
 * every copy of this module reads and writes the same.
 */
export const testingState = (): TestingState => {
  const known: unknown = Reflect.get(globalThis, key);
  if (known !== undefined) return FPF.unsafeCoerce(known);
  const state: TestingState = { failures: [], routes: new WeakMap() };
  Reflect.set(globalThis, key, state);
  return state;
};
