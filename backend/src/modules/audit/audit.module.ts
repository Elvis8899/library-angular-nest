import { defineModule, Token } from "@elvis8899/kit-server";
import { AuditLog } from "@elvis8899/kit-server/audit";
import { auditBindings } from "@modules/audit/audit.bindings";
import { AuditEntriesQuery } from "@modules/audit/queries/auditEntries.query";
import { UserRepository } from "@modules/user/database/user.repository.port";

// What it takes of other modules' providers: the names of who made each
// entry (user), and the entries every command's run writes (shared)
const uses: readonly Token[] = [UserRepository, AuditLog];

/** The audit screen's reads. */
export const auditModule = defineModule({
  name: "audit",
  providers: [AuditEntriesQuery],
  uses,
  routes: auditBindings,
});
