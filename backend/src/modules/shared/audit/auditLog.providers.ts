import { Provider } from "@elvis8899/kit-server";
import { AuditLog } from "@elvis8899/kit-server/audit";
import { RealAuditLog } from "@shared/audit/realAuditLog";

// Every command's run writes to it (auditedRuns)
export const auditLogProviders: readonly Provider[] = [
  { provide: AuditLog, useClass: RealAuditLog },
];
