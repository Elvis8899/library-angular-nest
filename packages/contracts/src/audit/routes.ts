import { PageQuery, route } from "@elvis8899/kit-routes";
import { AuditEntryPage, AuditQuery } from "./schemas.js";

/** The audit module's routes. */
export const auditRoutes = {
  auditEntries: route.get("audit", {
    query: PageQuery.extend(AuditQuery.shape),
    answers: AuditEntryPage,
  }),
};
