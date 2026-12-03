import type { ApiRoutesOf } from "@elvis8899/kit-routes";
import { auditRoutes } from "./audit/routes.js";
import { authRoutes } from "./auth/routes.js";
import { bookRoutes } from "./book/routes.js";
import { rentalRoutes } from "./rental/routes.js";
import { userRoutes } from "./user/routes.js";

/** Every module's routes: the backend serves each one
 * (contractRoutes.e2e-spec.ts). */
export const apiRouteTables = {
  audit: auditRoutes,
  auth: authRoutes,
  user: userRoutes,
  // Lending example
  book: bookRoutes,
  rental: rentalRoutes,
};

/** Every route by `"METHOD path"`: what a client calls. */
export type ApiRoutes = ApiRoutesOf<typeof apiRouteTables>;
