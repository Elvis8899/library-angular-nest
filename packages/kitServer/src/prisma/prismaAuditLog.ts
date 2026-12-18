import { z } from "zod";
import { FPF, TE } from "../application/monads.js";
import { validateFromUnknown } from "../application/validateWith.js";
import {
  AuditEntry,
  namesOf,
  type AuditNames,
  type NamesGiven,
  type NewAuditEntry,
} from "../audit/auditEntry.js";
import { AuditLog, filterParts, type AuditFilter } from "../audit/auditLog.js";
import {
  loadPage,
  type PageWindow,
  type Paginated,
  type RowValidator,
} from "../database/rows.js";
import { RealUUIDGeneratorService } from "../uuid/realUUIDGenerator.service.js";
import { prismaTasks, type PrismaTasks } from "./prismaTasks.js";

/** The audit entries' model, as Prisma's delegate reads and writes it. */
export interface AuditRows {
  create(args: object): Promise<unknown>;
  findMany(args: object): Promise<unknown[]>;
  count(args: object): Promise<number>;
}

const whereOf = <Named extends object>(filter: AuditFilter<Named>): object => {
  const { equal, part, from, before } = filterParts(filter);
  return {
    ...Object.fromEntries(equal),
    // Beside the whole name, when both are given
    ...(part !== undefined && {
      AND: { useCase: { contains: part, mode: "insensitive" } },
    }),
    ...((from ?? before) && {
      recordedAt: { ...(from && { gte: from }), ...(before && { lt: before }) },
    }),
  };
};

/**
 * The audit in the app's table, through Prisma: a model with `id`, `userId`
 * and `recordId` (nullable), `useCase`, `input` (`Json?`), `recordedAt`
 * (`@default(now())`) and a column for each of the app's `names`. The app's
 * adapter names its model, and its `names` when it has any:
 *
 *   export class RealAuditLog extends PrismaAuditLog<AuditedSection> {
 *     constructor(prisma: PrismaService) {
 *       super(() => prisma.auditEntry, AuditedSection);
 *     }
 *   }
 *   injectable(RealAuditLog, [PrismaService]);
 */
export abstract class PrismaAuditLog<
  Named extends object = object,
> extends AuditLog<Named> {
  private readonly rows: PrismaTasks<AuditRows>;
  private readonly validate: RowValidator<AuditEntry<Named>>;
  private readonly uuids = new RealUUIDGeneratorService();

  readonly names: AuditNames<Named>;

  constructor(model: () => AuditRows, ...names: NamesGiven<Named>) {
    super();
    this.names = namesOf<Named>(names);
    this.rows = prismaTasks(model);
    this.validate = validateFromUnknown(
      z.intersection(AuditEntry, this.names),
      "AuditEntry",
    );
  }

  record = ({
    input,
    ...entry
  }: NewAuditEntry<Named>): TE.TaskEither<Error, void> =>
    FPF.pipe(
      this.rows.create({
        data: {
          ...entry,
          id: this.uuids.generateUUID(),
          // Left out when there's none: a null would be JSON's, not the
          // column's
          ...(input !== null && { input }),
        },
      }),
      TE.asUnit,
    );

  findPage = (
    filter: AuditFilter<Named>,
    window: PageWindow,
  ): TE.TaskEither<Error, Paginated<AuditEntry<Named>>> => {
    const where = whereOf(filter);
    return loadPage(
      {
        rows: (page) =>
          this.rows.findMany({
            where,
            ...page,
            orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
          }),
        total: () => this.rows.count({ where }),
      },
      this.validate,
    )(window);
  };
}
