import { FPF, injectable, perform, Query, RTE } from "@elvis8899/kit-server";
import { AuditEntry as AuditEntryContract, Sent } from "@library/contracts";
import {
  auditEntryView,
  AuditQueryInput,
} from "@modules/audit/domain/auditQuery";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userNamesRTE } from "@modules/user/database/userNames";
import { AuditLog } from "@shared/audit/auditLog";
import { Paginated } from "@shared/utils/database/repository.port";
import { PageRequestSchema } from "@shared/utils/domain/query.base";
import { z } from "zod";

const Input = z.object({
  page: PageRequestSchema,
  filters: AuditQueryInput,
});
type Input = z.output<typeof Input>;

/** A page of the audit, each entry with the name of who made it. */
export type AuditPage = Paginated<Sent<typeof AuditEntryContract>>;

export class AuditEntriesQuery extends Query(Input)<AuditPage> {
  constructor(
    private readonly auditLog: AuditLog,
    private readonly userRepository: UserRepository,
  ) {
    super();
  }

  protected pipeline({ page: window, filters }: Input) {
    return FPF.pipe(
      perform(this.auditLog).findPage(filters, window),
      RTE.bindTo("page"),
      RTE.bind("names", ({ page }) =>
        userNamesRTE(this.userRepository)(
          page.data.map(({ userId }) => userId),
        ),
      ),
      RTE.map(({ page: { data, ...paging }, names }) => ({
        ...paging,
        data: data.map(auditEntryView(names)),
      })),
    );
  }
}
injectable(AuditEntriesQuery, [AuditLog, UserRepository]);
