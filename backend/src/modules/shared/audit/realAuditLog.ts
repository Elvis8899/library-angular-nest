import { Prisma } from "@db/generated/client";
import {
  FPF,
  injectable,
  RealUUIDGeneratorService,
  TE,
  validateFromUnknown,
} from "@elvis8899/kit-server";
import { AuditEntry, NewAuditEntry } from "@shared/audit/auditEntry";
import { AuditFilter, AuditLog } from "@shared/audit/auditLog";
import { PrismaService } from "@shared/prisma/prisma.service";
import { prismaTasks } from "@shared/utils/database/prismaTasks";
import { Paginated } from "@shared/utils/database/repository.port";
import { loadPage } from "@shared/utils/database/rowValidation";
import { PageWindow } from "@shared/utils/domain/query.base";

export const auditWhere = ({
  userId,
  useCase,
  recordId,
  from,
  before,
}: AuditFilter): Prisma.AuditEntryWhereInput => ({
  ...(userId && { userId }),
  ...(useCase && { useCase: { contains: useCase, mode: "insensitive" } }),
  ...(recordId && { recordId }),
  ...((from ?? before) && {
    recordedAt: { ...(from && { gte: from }), ...(before && { lt: before }) },
  }),
});

export class RealAuditLog implements AuditLog {
  constructor(
    private prisma: PrismaService,
    private uuids: RealUUIDGeneratorService,
  ) {}

  private validator = validateFromUnknown(AuditEntry, "AuditEntry");
  private entries = prismaTasks(() => this.prisma.auditEntry);

  record = ({ input, ...entry }: NewAuditEntry): TE.TaskEither<Error, void> =>
    FPF.pipe(
      this.entries.create({
        data: {
          ...entry,
          id: this.uuids.generateUUID(),
          // Plain JSON already (auditEntryOf)
          input: input === null ? Prisma.DbNull : FPF.unsafeCoerce(input),
        },
      }),
      TE.asUnit,
    );

  findPage = (
    filter: AuditFilter,
    window: PageWindow,
  ): TE.TaskEither<Error, Paginated<AuditEntry>> => {
    const where = auditWhere(filter);
    return loadPage(
      {
        rows: ({ skip, take }) =>
          this.entries.findMany({
            where,
            skip,
            take,
            orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
          }),
        total: () => this.entries.count({ where }),
      },
      this.validator,
    )(window);
  };
}
injectable(RealAuditLog, [PrismaService, RealUUIDGeneratorService]);
