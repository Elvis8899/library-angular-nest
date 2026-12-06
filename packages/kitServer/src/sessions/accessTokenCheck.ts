import type { FastifyRequest } from "fastify";
import { injectable } from "../application/container.js";
import type { RouteCheck } from "../http/bindRoutes.js";
import { unauthorized } from "../http/httpError.js";
import { Sessions } from "./sessions.js";

/** The Bearer token of a request's Authorization header, if any. */
export const bearerToken = (request: {
  headers: { authorization?: string };
}): string | undefined => {
  const [type, token] = request.headers.authorization?.split(" ") ?? [];
  return type === "Bearer" ? token : undefined;
};

/**
 * Every route's first check but a public one's: the Bearer access token,
 * checked by the sessions (`verifyAccess`, the app's claim check given the
 * request), sets the request's `user` to its claims (the app declares its
 * type, merging into Fastify's request). No token, an invalid one or one
 * the claim check refuses is a 401 without a code, on which the client
 * logs out; a token from before its login's access changed, the app's
 * `accessChanged` error, on which the client refreshes and tries again.
 */
export class AccessTokenCheck implements RouteCheck {
  constructor(private readonly sessions: Sessions) {}

  async check(request: FastifyRequest): Promise<void> {
    const token = bearerToken(request);
    if (!token) throw unauthorized();
    const checked = await this.sessions.verifyAccess(token, request);
    if (checked.status === "invalid") throw unauthorized();
    // Set first, so the request's log says whose it was
    Object.assign(request, { user: checked.claims });
    if (checked.status === "outdated")
      throw this.sessions.errors.accessChanged();
  }
}
injectable(AccessTokenCheck, [Sessions]);
