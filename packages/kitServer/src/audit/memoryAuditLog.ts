import { randomUUID } from "node:crypto";
import { TE } from "../application/monads.js";
import type { PageWindow, Paginated } from "../database/rows.js";
import {
  namesOf,
  type AuditEntry,
  type AuditNames,
  type NamesGiven,
  type NewAuditEntry,
} from "./auditEntry.js";
import { AuditLog, filterParts, type AuditFilter } from "./auditLog.js";

const matches = <Named extends object>(filter: AuditFilter<Named>) => {
  const { equal, part, from, before } = filterParts(filter);
  return (entry: AuditEntry<Named>): boolean =>
    equal.every(([name, value]) => Reflect.get(entry, name) === value) &&
    (part === undefined ||
      entry.useCase.toLowerCase().includes(part.toLowerCase())) &&
    (from === undefined || entry.recordedAt >= from) &&
    (before === undefined || entry.recordedAt < before);
};

/** The audit kept in memory, for the specs; an app whose entries name more
 * gives their schema: `class FakeAuditLog extends
 * MemoryAuditLog<AuditedSection> { constructor() { super(AuditedSection) } }`. */
export class MemoryAuditLog<
  Named extends object = object,
> extends AuditLog<Named> {
  /** What was recorded, oldest first; specs inspect or add to it. */
  readonly entries: AuditEntry<Named>[] = [];
  /** The time the next entries get; specs set it. */
  now = new Date("2026-10-21T12:00:00Z");
  readonly names: AuditNames<Named>;

  constructor(...names: NamesGiven<Named>) {
    super();
    this.names = namesOf<Named>(names);
  }

  record = (entry: NewAuditEntry<Named>): TE.TaskEither<Error, void> => {
    this.entries.push({ ...entry, id: randomUUID(), recordedAt: this.now });
    return TE.right(undefined);
  };

  findPage = (
    filter: AuditFilter<Named>,
    { page, limit, offset }: PageWindow,
  ): TE.TaskEither<Error, Paginated<AuditEntry<Named>>> => {
    const found = this.entries.filter(matches(filter)).reverse();
    return TE.right({
      count: found.length,
      page,
      limit,
      data: found.slice(offset, offset + limit),
    });
  };
}
