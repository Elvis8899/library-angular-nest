import { requestContext } from "@fastify/request-context";

/** What a run learns as it goes that its audit entry keeps besides its
 * input: the session a refresh rotated (`id`, the entry's record). */
export type AuditNote = Readonly<Record<string, unknown>>;

declare module "@fastify/request-context" {
  interface RequestContextData {
    // The account a request comes from, once its checks passed
    requesterId: string | null;
    auditNote: AuditNote;
  }
}

/**
 * Keeps who sent the request where the use cases it runs read it, so the
 * audit knows who changed what without every command carrying it: in
 * `serveApi`'s `onChecked`, once a route's checks set the user (none on a
 * public route).
 */
export const keepRequester = (
  user: { sub?: unknown } | null | undefined,
): void => {
  requestContext.set(
    "requesterId",
    typeof user?.sub === "string" ? user.sub : null,
  );
};

/**
 * The account a request turns out to come from, once it's known: a login's
 * or a refresh's, which come without one. Their audit entries name it.
 */
export const identifyRequester = (userId: string): void => {
  requestContext.set("requesterId", userId);
};

/** Who sent the request being handled; null outside one (a script, a
 * spec) or without a login. */
export const currentRequesterId = (): string | null =>
  requestContext.get("requesterId") ?? null;

/**
 * Adds to the audit entry of the command the request runs what its run
 * learned and its input doesn't say: never a password or a token. Nothing
 * outside a request (a script), as `identifyRequester`.
 */
export const noteForAudit = (note: AuditNote): void => {
  requestContext.set("auditNote", { ...currentAuditNote(), ...note });
};

/** What the request's run noted for its audit entry, if anything. */
export const currentAuditNote = (): AuditNote | undefined =>
  requestContext.get("auditNote");
