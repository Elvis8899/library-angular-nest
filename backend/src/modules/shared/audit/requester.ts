import { requestContext } from "@fastify/request-context";

declare module "@fastify/request-context" {
  interface RequestContextData {
    // The account a request comes from, once its checks passed
    requesterId: string | null;
  }
}

/**
 * Keeps who sent the request where the use cases it runs read it
 * (`currentRequesterId`), so the audit knows who changed what without every
 * command carrying it. Runs once a route's checks passed, which set the
 * user (none on a public route).
 */
export const keepRequester = (user: { sub?: unknown } | null | undefined) => {
  requestContext.set(
    "requesterId",
    typeof user?.sub === "string" ? user.sub : null,
  );
};

/** Who sent the request being handled; null outside one (a script, a
 * spec) or without a login. */
export const currentRequesterId = (): string | null =>
  requestContext.get("requesterId") ?? null;
