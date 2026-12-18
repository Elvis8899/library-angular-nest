import { z } from "zod";
import { FPF } from "../application/monads.js";
import { UUID } from "../uuid/uuid.js";
import type { AuditNote } from "./requester.js";

/** A larger input is kept as `{ truncated: true, length }`. */
const maxInputLength = 16_000;

/**
 * Who changed what: one per command that succeeded, with the command's
 * name, the record it named and what it logs of its input (never passwords
 * or tokens), besides what an app's entries name of their own (`Named`: the
 * section, from its `AuditNames`).
 */
export const AuditEntry = z.object({
  id: UUID,
  /** The account that asked; null without one (a script). */
  userId: z.string().nullable(),
  useCase: z.string().min(1),
  recordId: z.string().nullable(),
  input: z.unknown(),
  recordedAt: z.date(),
});
export type AuditEntry<Named extends object = object> = z.output<
  typeof AuditEntry
> &
  Named;

/** An entry to store; the store gives it its id and time. */
export type NewAuditEntry<Named extends object = object> = Omit<
  z.output<typeof AuditEntry>,
  "id" | "recordedAt"
> &
  Named;

/**
 * What an app's entries name besides the record, each a column of its
 * table, read from the command's input and from the row: every field with
 * what it is when the input doesn't name it,
 * `z.object({ section: z.enum(Section).nullable().catch(null) })`.
 */
export type AuditNames<Named extends object> = z.ZodType<Named>;

/** The schema an app's adapters are given last: none when its entries name
 * only the record. */
export type NamesGiven<Named extends object> = object extends Named
  ? [names?: AuditNames<Named>]
  : [names: AuditNames<Named>];

/** The schema given, or one naming nothing. */
export const namesOf = <Named extends object>([
  names,
]: NamesGiven<Named>): AuditNames<Named> =>
  names ?? FPF.unsafeCoerce(z.object({}));

const Identified = z.object({ id: z.string().max(64) });

// The record a command or its result names: an object's id, or a lone one
const idIn = (value: unknown): string | null => {
  const named = Identified.safeParse(
    typeof value === "string" ? { id: value } : value,
  );
  return named.success ? named.data.id : null;
};

// Plain JSON (dates as strings), cut when too large or not serializable
const storedInput = (input: unknown): unknown => {
  if (input === undefined) return null;
  try {
    const json = JSON.stringify(input);
    return json.length > maxInputLength
      ? { truncated: true, length: json.length }
      : JSON.parse(json);
  } catch {
    return { truncated: true };
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// The input with what the run noted: beside an object's fields, else beside
// the input itself
const withNote = (input: unknown, note: AuditNote | undefined): unknown => {
  if (note === undefined) return input;
  if (input === undefined) return note;
  return isRecord(input) ? { ...input, ...note } : { input, ...note };
};

/** A command that succeeded, as its audit entry tells it. */
export interface AuditedCommand<Named extends object> {
  useCase: string;
  /** What it logs of its input. */
  input: unknown;
  /** What it answered. */
  result?: unknown;
  userId: string | null;
  /** What its run noted (`noteForAudit`). */
  note?: AuditNote | undefined;
  names: AuditNames<Named>;
}

/**
 * The entry for a command that succeeded: the record its input names (`id`,
 * or the id it is), or the id of what it answered (a record it created),
 * and what its run noted with its input, which may name the record too.
 */
export const auditEntryOf = <Named extends object>({
  useCase,
  input: logged,
  result,
  userId,
  note,
  names,
}: AuditedCommand<Named>): NewAuditEntry<Named> => {
  const input = withNote(logged, note);
  return {
    ...names.parse(isRecord(input) ? input : {}),
    userId,
    useCase,
    recordId: idIn(input) ?? idIn(result),
    input: storedInput(input),
  };
};
