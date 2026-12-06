import type { RateLimitOptions } from "@fastify/rate-limit";
import { tooManyRequests } from "./httpError.js";

/** A route's limit on attempts: what it limits, how many, and what the
 * refused one is told. */
export interface AttemptLimitOptions {
  /** What it limits, which names its counters: "login", "signUp". */
  name: string;
  /** Attempts allowed per client within the window. */
  max: number;
  windowSeconds: number;
  /**
   * The body's fields that, with the client's IP, count as one client,
   * each lowercased: `["email"]` keeps a login's limit per account when
   * every request arrives from one proxy's IP. None, the IP alone.
   */
  keyFields?: readonly string[];
  /** The 429's message, which says what was tried too often. */
  message: string;
}

// A body's field as a key's part: a text lowercased, anything else nothing
const fieldOf = (body: unknown, field: string): string => {
  const value: unknown =
    typeof body === "object" && body !== null
      ? Reflect.get(body, field)
      : undefined;
  return typeof value === "string" ? value.toLowerCase() : "";
};

/** Who an attempt counts for: the limit's name, the client's IP and the
 * key fields of its body, joined by colons, `name:ip:fields…`
 * (`login:10.0.0.1:ana@x.com`); `name:ip` without key fields. */
export const attemptKey =
  ({ name, keyFields = [] }: Pick<AttemptLimitOptions, "name" | "keyFields">) =>
  (request: { ip?: string; body?: unknown }): string =>
    [
      name,
      request.ip ?? "",
      ...keyFields.map((field) => fieldOf(request.body, field)),
    ].join(":");

/**
 * A binding's `rateLimit`: at most `max` attempts per client (its IP and
 * key fields) within the window, counted once the body is read (the
 * preHandler hook); the next is a 429 with the message. Each use names
 * what it limits, so a route's counters and refusal are its own.
 */
export const attemptLimit = ({
  name,
  max,
  windowSeconds,
  keyFields,
  message,
}: AttemptLimitOptions): RateLimitOptions => ({
  max,
  timeWindow: windowSeconds * 1000,
  hook: "preHandler",
  keyGenerator: attemptKey({ name, keyFields }),
  errorResponseBuilder: () => tooManyRequests(message),
});
