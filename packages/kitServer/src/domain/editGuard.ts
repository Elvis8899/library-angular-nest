import { createHash } from "node:crypto";
import type { z } from "zod";
import { E, FPF, TE } from "../application/monads.js";
import type { ChangedMeanwhileDomainError } from "./domain.errors.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

// Prisma's Decimal, by its shape, when a row wasn't read through its schema
const isDecimal = (value: object): value is { toNumber: () => number } =>
  "toNumber" in value && typeof value.toNumber === "function";

// Text that sorts and compares the same wherever it's read
const textOf = (value: unknown): string => JSON.stringify(canonical(value));

// One value for what's stored, however it was read: a date as its ISO
// string, a Decimal as its number, null and missing alike, and a list in an
// order of its own, since rows come back in any. Open tabs carry what's made
// of it across a deploy: a change here refuses their next save, so it's a
// breaking one (the specs' fixtures)
const canonical = (value: unknown): unknown => {
  if (!isRecord(value)) return value;
  if (value instanceof Date) return value.toISOString();
  if (isDecimal(value)) return value.toNumber();
  if (Array.isArray(value)) return value.map(textOf).sort();
  return Object.keys(value)
    .sort()
    .filter((key) => (value[key] ?? null) !== null)
    .map((key) => [key, textOf(value[key])].join(":"));
};

const hashOf = (value: unknown): string =>
  createHash("sha256").update(textOf(value)).digest("base64url").slice(0, 16);

// A record's whose edited fields are all empty
const emptyFingerprint = hashOf({});

/** A list whose order the form sets, so moving a line is a change:
 * `lines: ({ lines }) => inOrder(lines)`. */
export const inOrder = (list: readonly unknown[]): Record<string, unknown> =>
  Object.fromEntries(list.entries());

// The fields of a form's request: every option's, where it's one of several
type FieldOf<Request> =
  Request extends z.ZodObject<infer Shape> ? keyof Shape & string : never;

/** How an edit form's fields read off the stored record, every field of its
 * request: true, the record's of the same name; a function of the record;
 * null, none holds it (a confirmation, a new password). */
export type EditedFields<Request, Stored> = {
  readonly [Field in FieldOf<Request>]:
    | ((stored: Stored) => unknown)
    | (Field extends keyof NonNullable<Stored> ? true : never)
    | null;
};

type Read<Stored> = ((stored: Stored) => unknown) | true | null;

/** An edit's outcome, let through or refused. */
type Guarded<Edit> = <Edited extends Edit>(
  edited: E.Either<Error, Edited>,
) => E.Either<Error, Edited>;

/** An edit form that won't save over someone else's change (`editGuard`'s
 * `editedForm`). */
export interface EditedForm<Stored> {
  /** What the form edits of a record, in 16 characters that tell nothing of
   * it: the record's answer carries it, and the form's save sends it back. */
  fingerprint: (stored: Stored) => string;

  /**
   * An edit's outcome, unless the fields are no longer as the form opened
   * them: then the refusal, whatever else the edit met. A save that would
   * leave the fields as they are passes, so one sent again does.
   *
   * `opened` is the fingerprint the save sent; without one, the form opened
   * on no record, and the save passes only while there's still none, or one
   * whose fields the form edits are all empty (`acceptMissing` aside). `before` is the row the edit read,
   * and the one its write must be conditional on (`takeAsRead`), or two
   * saves at the same moment would both pass. `recordOf` finds the record in
   * an outcome that holds more.
   */
  guard: {
    (opened: string | undefined, before: Stored): Guarded<Stored>;
    <Edit>(
      opened: string | undefined,
      before: Stored,
      recordOf: (edit: Edit) => Stored,
    ): Guarded<Edit>;
  };

  /** What it refuses with. */
  changed: () => ChangedMeanwhileDomainError;
}

/** What tells a row's versions apart, which every write of it moves: its
 * `updatedAt`, or a counter. */
export type Revision = Date | number;

const keyOf = (revision: Revision | null | undefined): number | null =>
  revision instanceof Date ? revision.getTime() : (revision ?? null);

export interface EditGuardOptions {
  /** What every form's save over someone else's change is refused with: the
   * app's error, a `changedMeanwhileError` with its code and texts. */
  changed: () => ChangedMeanwhileDomainError;
  /** Whether a save that says no fingerprint passes, as one from before the
   * app had them, still open in a tab, does. For the deploy that brings the
   * guard, and off in the next. */
  acceptMissing?: boolean;
}

export interface EditGuard {
  /**
   * Declares an edit form beside its request, each of the request's fields
   * with how the stored record holds it (`EditedFields`). One left out
   * doesn't compile, nor load: added to the request alone, it would be lost
   * without a word when two people edit it.
   *
   *   export const bookForm = editedForm(BookRequest)<Book>({
   *     title: true,
   *     authorIds: ({ authors }) => authors.map(({ id }) => id),
   *     confirmSimilar: null,
   *   });
   *
   * Several requests (a form that sends one of them) cover the fields of all.
   */
  editedForm: <const Requests extends readonly z.ZodObject[]>(
    ...requests: Requests
  ) => <Stored>(
    fields: EditedFields<Requests[number], Stored>,
  ) => EditedForm<Stored>;

  /**
   * In an edit's transaction, its row only as the edit read it: `take`
   * stamps the row where its revision is still that, which holds it until
   * the transaction ends, and one that took no row stops it with `changed`.
   *
   *   await takeAsRead(read, (updatedAt) =>
   *     tx.book.updateMany({
   *       where: { id: book.id, updatedAt },
   *       data: { updatedAt: book.updatedAt },
   *     }),
   *   );
   *
   * Without a `read` (a new row, a write that isn't a form's), any.
   */
  takeAsRead: <R extends Revision>(
    read: R | undefined,
    take: (read: R) => Promise<{ count: number }>,
  ) => Promise<void>;

  /**
   * The same for a fake: the save, unless the row it holds isn't at the
   * revision read (`ifAsRead(this.rows.get(book.id)?.updatedAt, read, () =>
   * this.saveRow(book))`). A `read` of null expects no row yet, as a
   * database's insert does.
   */
  ifAsRead: <T>(
    held: Revision | null | undefined,
    read: Revision | null | undefined,
    save: () => TE.TaskEither<Error, T>,
  ) => TE.TaskEither<Error, T>;
}

/**
 * An app's guard against a save over someone else's change, made once with
 * the app's own error:
 *
 *   export const { editedForm, takeAsRead, ifAsRead } = editGuard({
 *     changed: editedMeanwhileException,
 *   });
 *
 * An edit form sends every field as it was when opened, so saving one over a
 * change made meanwhile would undo that change unseen. Here a record's
 * answer carries a fingerprint of just what its form edits, the save sends it
 * back (kit-routes' `editQuery`), and it's refused when those fields aren't
 * what they were: never for a change of the rest of the record (a stock, a
 * status).
 */
export const editGuard = ({
  changed,
  acceptMissing = false,
}: EditGuardOptions): EditGuard => ({
  editedForm:
    (...requests) =>
    <Stored>(fields: Readonly<Record<string, Read<Stored>>>) => {
      checkCovers(requests, Object.keys(fields));
      return formOf(fields, { changed, acceptMissing });
    },
  takeAsRead: async (read, take) => {
    if (read !== undefined && (await take(read)).count === 0) throw changed();
  },
  ifAsRead: (held, read, save) =>
    read === undefined || keyOf(held) === keyOf(read)
      ? save()
      : TE.left(changed()),
});

const formOf = <Stored>(
  fields: Readonly<Record<string, Read<Stored>>>,
  { changed, acceptMissing }: Required<EditGuardOptions>,
): EditedForm<Stored> => {
  const fingerprint = (stored: Stored) =>
    hashOf(
      Object.fromEntries(
        Object.entries(fields).map(([field, read]) => [
          field,
          read === true
            ? isRecord(stored)
              ? stored[field]
              : null
            : read?.(stored),
        ]),
      ),
    );
  // A form that opened on no record has no fingerprint to send, and one by
  // now would be overwritten unseen; one with all its fields empty wouldn't
  const passes = (opened: string | undefined, before: Stored): boolean =>
    opened === undefined
      ? acceptMissing ||
        (before ?? null) === null ||
        fingerprint(before) === emptyFingerprint
      : opened === fingerprint(before);
  return {
    fingerprint,
    guard:
      <Edit>(
        opened: string | undefined,
        before: Stored,
        // The overloads': without it, an edit is the record itself
        recordOf: (edit: Edit) => Stored = FPF.unsafeCoerce,
      ) =>
      <Edited extends Edit>(
        edited: E.Either<Error, Edited>,
      ): E.Either<Error, Edited> =>
        passes(opened, before) ||
        (E.isRight(edited) &&
          fingerprint(recordOf(edited.right)) === fingerprint(before))
          ? edited
          : E.left(changed()),
    changed,
  };
};

// The types ask for every field already; this is what they don't see, a
// request whose shape they lost
const checkCovers = (requests: readonly z.ZodObject[], covered: string[]) => {
  const edits = new Set(requests.flatMap(({ shape }) => Object.keys(shape)));
  const problems = [
    ...[...edits]
      .filter((field) => !covered.includes(field))
      .map((field) => `${field} isn't covered`),
    ...covered
      .filter((field) => !edits.has(field))
      .map((field) => `${field} isn't the request's`),
  ];
  if (problems.length > 0)
    throw new Error(`An edit form off its request: ${problems.join(", ")}`);
};
