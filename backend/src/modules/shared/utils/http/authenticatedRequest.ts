import { UserRole } from "@library/contracts";

/** The claims of a verified access token. */
export interface RequestJWTPayload {
  sub: string;
  email: string;
  role: UserRole;
  // The user's token version when it was issued; absent from tokens issued
  // before access tokens carried it
  ver?: number;
  iat: number;
  exp: number;
  aud: string;
  iss: string;
}

declare module "fastify" {
  interface FastifyRequest {
    /** Who the access token says sent it: AuthCheck, every route's first
     * check, sets it before any other check or binding reads it. A public
     * route's request has none, and its binding reads none. */
    user: RequestJWTPayload;
  }
}
