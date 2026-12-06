import {
  Container,
  type Provider,
  type Token,
} from "../application/container.js";
import { UseCaseObserver } from "../application/useCaseObserver.js";

/** Gets a provider, typed from its token: `get(UserRepository)`. */
export type TypedGet = <T>(token: Token<T>) => T;

/** The container's `get`, on its own. */
export const typedGet =
  (container: Container): TypedGet =>
  (token) =>
    container.get(token);

/**
 * A container for a spec's use cases: the app's defaults (its run's
 * providers, each port bound to its fake, a stopped clock), then the
 * spec's providers, each replacing a default for its token, and the specs'
 * observer (`runChecks(…)`) in place of the app's silent one. Use cases
 * run without more wiring: every container prepares the ones it builds.
 */
export const handlerContainer = ({
  defaults,
  providers = [],
  observer,
}: {
  defaults: readonly Provider[];
  providers?: readonly Provider[];
  observer?: UseCaseObserver;
}): { container: Container; get: TypedGet } => {
  const container = new Container(defaults).provide(...providers);
  if (observer) container.override(UseCaseObserver, observer);
  return { container, get: typedGet(container) };
};
