import { injectable } from "@elvis8899/kit-server";
import { PrismaRefreshSessions } from "@elvis8899/kit-server/prisma";
import { PrismaService } from "@shared/prisma/prisma.service";

/** The kit's refresh sessions in their table. */
export class RealRefreshSessionRepository extends PrismaRefreshSessions {
  constructor(prisma: PrismaService) {
    super(() => prisma.refreshSession);
  }
}
injectable(RealRefreshSessionRepository, [PrismaService]);
