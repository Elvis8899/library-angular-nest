import { Container, Token } from "@elvis8899/kit-server";

/** Gets a provider, typed from its class token: get(UserRepository). */
export type TypedGet = <T>(token: Token<T>) => T;

/** The container's get, on its own. */
export const typedGet =
  (container: Container): TypedGet =>
  (token) =>
    container.get(token);
