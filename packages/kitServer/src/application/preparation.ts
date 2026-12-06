import type { Token, Tokens } from "./container.js";

/**
 * What every instance of a base class gets once built, beside its
 * constructor's dependencies, from the container that built it: a use
 * case's run context (`useCaseRunContext`, which every container applies),
 * so its subclasses' constructors take only their own. A container applies
 * the others it's given (`new Container(providers, { prepare })`).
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
