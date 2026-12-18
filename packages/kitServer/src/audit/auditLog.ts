import type { TE } from "../application/monads.js";
import type { PageWindow, Paginated } from "../database/rows.js";
import type { AuditEntry, AuditNames, NewAuditEntry } from "./auditEntry.js";

/** What an audit's screen filters by, every field optional, a blank one no
 * filter; and by what the app's entries name (`Named`). */
export type AuditFilter<Named extends object = object> = {
  userId?: string | undefined;
  /** The command's whole name. */
  operation?: string | undefined;
  /** Part of the command's name, any case ("worker" finds UpdateWorker). */
  useCase?: string | undefined;
  recordId?: string | undefined;
  /** The instants the period covers, from included to before excluded. */
  from?: Date | undefined;
  before?: Date | undefined;
} & { [K in keyof Named]?: NonNullable<Named[K]> | undefined };

/**
 * Where the audit entries are kept: written once, never changed. An app
 * whose entries name more than the record has its own token:
 * `abstract class AppAuditLog extends AuditLog<{ section: Section | null }> {}`.
 */
export abstract class AuditLog<Named extends object = object> {
  /** What its entries name of a command's input, besides the record. */
  abstract readonly names: AuditNames<Named>;
  abstract record: (entry: NewAuditEntry<Named>) => TE.TaskEither<Error, void>;
  /** The entries matching the filter, newest first. */
  abstract findPage: (
    filter: AuditFilter<Named>,
    window: PageWindow,
  ) => TE.TaskEither<Error, Paginated<AuditEntry<Named>>>;
}

/** A filter told apart: the fields equal to a value, the app's own names
 * among them, and those that aren't an equality. */
export const filterParts = <Named extends object>({
  operation,
  useCase,
  from,
  before,
  ...equal
}: AuditFilter<Named>) => ({
  equal: Object.entries({ ...equal, useCase: operation }).filter(([, value]) =>
    Boolean(value),
  ),
  // Blank as none
  part: useCase === "" ? undefined : useCase,
  from,
  before,
});
