import { E, O, type TE } from "../application/monads.js";
import { DomainError } from "../domain/domain.errors.js";
import type { EditedForm } from "../domain/editGuard.js";

type Stored<Row> = () => TE.TaskEither<Error, O.Option<Row>>;

/** An edit form's route, as `editGuardCases` tries it: `Row` is the record
 * it edits, `Fields` what it sends. */
export interface GuardedEdit<Row, Fields> {
  form: EditedForm<Row>;
  /** The record now. */
  stored: Stored<Row>;
  /** Runs the route's use case, rejecting with its refusal. */
  send: (fields: Fields, editFingerprint?: string) => Promise<unknown>;
  /** One person's change of what the form edits. */
  mine: Fields;
  /** Another person's. */
  theirs: Fields;
  /** A change of the record the form doesn't edit. */
  elsewhere?: () => Promise<unknown>;
}

/** One of `editGuardCases`: its name, after "Should", and the problems it
 * finds, none when the guard holds. */
export interface EditGuardCase {
  name: string;
  problems: () => Promise<string[]>;
}

const recordOf = async <Row>(stored: Stored<Row>): Promise<Row> => {
  const found = await stored()();
  if (E.isLeft(found)) throw found.left;
  if (O.isNone(found.right)) throw new Error("There's no record to edit");
  return found.right.value;
};

// What a promise rejects with, or undefined
const refusalOf = async (run: Promise<unknown>): Promise<unknown> => {
  const [settled] = await Promise.allSettled([run]);
  return settled.status === "rejected" ? settled.reason : undefined;
};

const told = (refusal: unknown): string =>
  refusal === undefined
    ? "it was saved"
    : `it was refused with ${refusal instanceof DomainError ? refusal.code : String(refusal)}`;

/**
 * What an edit form's guard (kit-server's `editGuard`) promises, through its
 * route's use case: a save over someone else's change is refused, one sent
 * again isn't, nor one after a change of what the form doesn't edit. Each
 * case writes, so each is a test of its own, on data made anew:
 *
 *   describe.each([["updateBook", editGuardCases({ form: bookForm, … })]])(
 *     "%s",
 *     (_, cases) => {
 *       it.each(cases)("Should $name", async ({ problems }) => {
 *         expect(await problems()).toEqual([]);
 *       });
 *     },
 *   );
 */
export const editGuardCases = <Row, Fields>({
  form,
  stored,
  send,
  mine,
  theirs,
  elsewhere,
}: GuardedEdit<Row, Fields>): EditGuardCase[] => {
  const opened = async () => form.fingerprint(await recordOf(stored));
  const { code } = form.changed();
  const isGuards = (refusal: unknown) =>
    refusal instanceof DomainError && refusal.code === code;
  // A save that should go through and change what the form edits
  const saves = async (what: string, editFingerprint: string) => {
    const before = await opened();
    const refusal = await refusalOf(send(mine, editFingerprint));
    if (refusal !== undefined) return [`${what}: ${told(refusal)}`];
    return (await opened()) === before
      ? [`${what}: it changed nothing the form edits`]
      : [];
  };
  return [
    {
      name: "refuse a save over someone else's change, and take it opened again",
      problems: async () => {
        const before = await opened();
        await send(theirs, before);
        const refusal = await refusalOf(send(mine, before));
        if (!isGuards(refusal))
          return [`Over someone else's change, ${told(refusal)}`];
        return saves("Opened again", await opened());
      },
    },
    {
      name: "never refuse a save over its own change, sent again",
      problems: async () => {
        const before = await opened();
        await send(mine, before);
        // Refused for another reason, if at all
        const refusal = await refusalOf(send(mine, before));
        return isGuards(refusal) ? [`Sent again, ${told(refusal)}`] : [];
      },
    },
    ...(elsewhere
      ? [
          {
            name: "take a save after a change of what the form doesn't edit",
            problems: async () => {
              const before = await opened();
              await elsewhere();
              return saves("After a change elsewhere", before);
            },
          },
        ]
      : []),
  ];
};

/** A row by its revision: an `updatedAt`, a `version`, or both. */
export interface RevisedRow {
  updatedAt?: Date;
  version?: number;
}

/**
 * A repository's save of an edit writes the row only as the edit read it, so
 * of two at the same moment one is refused: the problems, none when it
 * does. For a port's suite, so its fake and its database repository are held
 * to the same:
 *
 *   expect(
 *     await savedAsReadProblems({
 *       stored: () => books.findById(book.id),
 *       save: ({ updatedAt }) => books.save(renamed, updatedAt),
 *     }),
 *   ).toEqual([]);
 *
 * The row is read by its `updatedAt`, its `version`, or both.
 */
export const savedAsReadProblems = async <Row extends RevisedRow>({
  stored,
  save,
}: {
  stored: Stored<Row>;
  save: (read: Row) => TE.TaskEither<Error, unknown>;
}): Promise<string[]> => {
  const row = await recordOf(stored);
  const { updatedAt, version } = row;
  const stale = {
    ...row,
    ...(updatedAt && { updatedAt: new Date(updatedAt.getTime() - 1) }),
    ...(version !== undefined && { version: version - 1 }),
  };
  const over = await save(stale)();
  if (
    E.isRight(over) ||
    !(over.left instanceof DomainError && over.left.changedMeanwhile)
  )
    return [
      `Over a row changed since it was read, ${told(E.isLeft(over) ? over.left : undefined)}`,
    ];
  const asRead = await save(row)();
  return E.isLeft(asRead) ? [`As read, ${told(asRead.left)}`] : [];
};
