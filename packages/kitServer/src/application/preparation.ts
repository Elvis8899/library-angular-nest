import type { Token, Tokens } from "./container.js";

/**
 * What every instance of a base class gets once built, beside its
 * constructor's dependencies, from the container that built it: a use
 * case's run context (`useCaseRunContext`), so its subclasses'
 * constructors take only their own. The kit's own: every container
 * applies that one, and no other.
 */
export interface Preparation {
  base: Token;
  dependencies: readonly Token[];
  prepare: (instance: never, ...dependencies: never) => void;
}

/** A preparation, its function typed by the base and the tokens it takes. */
export const preparation = <T, D extends readonly unknown[]>(
  base: Token<T>,
  dependencies: Tokens<D>,
  prepare: (instance: T, ...dependencies: D) => void,
): Preparation => ({ base, dependencies, prepare });
