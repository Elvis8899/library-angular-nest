import { injectable } from "@elvis8899/kit-server";
import { PrismaAuditLog } from "@elvis8899/kit-server/prisma";
import { PrismaService } from "@shared/prisma/prisma.service";

/** The audit in the AuditEntry table. */
export class RealAuditLog extends PrismaAuditLog {
  constructor(prisma: PrismaService) {
    super(() => prisma.auditEntry);
  }
}
injectable(RealAuditLog, [PrismaService]);
