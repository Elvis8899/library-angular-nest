import type { ErrorCode, ErrorDetails } from "@elvis8899/kit-routes";
import type { ApiCall } from "../api/apiRoutes";

/** An error the API answered, as the error interceptor passes it on. */
export interface ApiError {
  message?: string;
  code?: ErrorCode;
  details?: unknown;
}

/** The codes a call may fail with: either call's, for a save that edits
 * or creates. */
export type RefusalsOf<Call> =
  Call extends ApiCall<unknown, infer Code> ? Code : never;

/**
 * The error's details when the API answered with one of the codes, typed
 * as the contracts say each code sends them (kit-routes' `ErrorDetailsOf`);
 * null for any other error. It takes the call the error came from
 * (`ApiService`'s answer, or a save that either edits or creates), and only
 * codes its route lists in `errors` (either route's):
 * `detailsOf(error, save, "user.emailTaken")`.
 */
export const detailsOf = <
  Call extends ApiCall<unknown, never>,
  C extends RefusalsOf<Call>,
>(
  error: unknown,
  _call: Call,
  ...codes: C[]
): ErrorDetails<C> | null => {
  const { code, details } = (error ?? {}) as ApiError;
  return code !== undefined && (codes as ErrorCode[]).includes(code)
    ? ((details ?? null) as ErrorDetails<C> | null)
    : null;
};

/**
 * Whether the error is the API's refusal, as the error interceptor passes
 * it on: its body, with its `code` (a refresh refused: the session ended),
 * unlike a request that didn't reach it (no connection, a proxy's 502) or
 * that it failed to answer (a 5xx, coded too: kit-server's `unknown`, when
 * its database fails), after which the session may still go on.
 */
export const isApiRefusal = (error: unknown): error is ApiError =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  typeof error.code === "string" &&
  !(
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    error.statusCode >= 500
  );

/**
 * Whether the API refused a write because what it read changed meanwhile
 * (a 409 the API marks `changedMeanwhile`, kit-server's
 * `changedMeanwhileError`): another save got there first, and the screen
 * must reload before trying again.
 */
export const isChangedMeanwhile = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "changedMeanwhile" in error &&
  error.changedMeanwhile === true;

/**
 * An API error with its text in the first of the languages its `messages`
 * has (kit-routes' `ErrorLocales`), as its `message`: the screen's language,
 * then a fallback (`[translate.getCurrentLang(), "pt-BR"]`). The error as
 * it came when it has none of them.
 */
export const inLanguage = <Body extends object>(
  body: Body,
  languages: readonly (string | null | undefined)[],
): Body => {
  const messages: unknown = "messages" in body ? body.messages : undefined;
  if (typeof messages !== "object" || messages === null) return body;
  const texts = new Map<string, unknown>(Object.entries(messages));
  const message = languages
    .map((language) => (language ? texts.get(language) : undefined))
    .find((text) => typeof text === "string");
  return message === undefined ? body : { ...body, message };
};
