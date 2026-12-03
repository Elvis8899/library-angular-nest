import type { AuditEntry } from "@library/contracts";

/** Who changed what: one per write that succeeded. */
export type AuditEntryEntity = AuditEntry;

/** The screen's filters; a blank one is none. */
export interface AuditQuery {
  userId: string;
  useCase: string;
  recordId: string;
  // yyyy-MM-dd, both days included
  from: string;
  to: string;
}

export const noAuditFilters: AuditQuery = {
  userId: "",
  useCase: "",
  recordId: "",
  from: "",
  to: "",
};

// The moment a yyyy-MM-dd day starts here, the given number of days later
const dayStart = (day: string, later = 0): Date => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date + later);
};

/** The filters the API reads: the filled ones (a blank one isn't sent),
 * the days as the moments they cover in the browser's time zone (`from`,
 * and `before` the day after `to`). */
export const auditParams = ({ from, to, ...texts }: AuditQuery) => ({
  ...texts,
  from: from ? dayStart(from) : undefined,
  before: to ? dayStart(to, 1) : undefined,
});

/** The input as indented JSON, for the entry's details. */
export const inputText = (input: unknown): string =>
  input === null || input === undefined ? "" : JSON.stringify(input, null, 2);
