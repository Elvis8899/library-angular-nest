import { A, E, FPF, O } from "../application/monads.js";
import type { DomainError } from "../domain/domain.errors.js";

/**
 * One rule that no two rows share a value: `key` gives the row's value,
 * scope included (`${section}|${nameKey(name)}`), or null when the row
 * doesn't take part (an empty plate; a name among the inactive machines,
 * which a partial index leaves out), as Postgres never counts NULLs as
 * equal. `error` is what a clash answers; its own type is kept, so a
 * command can call it with the details its check found.
 */
export interface UniqueKey<T> {
  readonly key: (row: T) => string | null;
  readonly error: () => DomainError;
}

/** A module's unique keys over one kind of row, each by its name. */
export type UniqueKeys<T, K extends string = string> = Readonly<
  Record<K, UniqueKey<T>>
>;

/**
 * Declares a row's unique keys once: the domain's checks (`clashOf`,
 * `ensureFree`), the fake's (`repeatedKey`) and the Prisma adapter's index
 * map (`indexesOf`) are all read from it, so they can't drift apart.
 *
 *   export const subsectionKeys = uniqueKeys<Subsection>()({
 *     name: { key: ({ section, name }) => scoped(section, nameKey(name)),
 *             error: workerSubsectionTakenException },
 *   });
 */
export const uniqueKeys =
  <T>() =>
  <const Keys extends Record<string, UniqueKey<T>>>(
    keys: Keys,
  ): Readonly<Keys> =>
    keys;

/** A key's value within a scope (a section, a parent), as the composite
 * index `@@unique([scope, key])` compares it. */
export const scoped = (scope: string, key: string) => `${scope}|${key}`;

/** The key names, in declaration order. */
const namesOf = <T, K extends string>(keys: UniqueKeys<T, K>): K[] =>
  FPF.unsafeCoerce(Object.keys(keys));

/** The first key a row shares with another one, and that other row. */
export interface Clash<T, K extends string> {
  key: K;
  other: T;
}

/** What a check compares: the fields the keys read, and the id of the row
 * it would be (none for a new one), which isn't compared with itself. */
export type Probe<T> = T & { readonly id?: string };

/**
 * The first of the keys (all, or `only` those) on which `row` clashes with
 * another of `rows` (another id): the check a command makes before writing,
 * whose error can name the row it found. Keys declared over the fields they
 * read (`{ name }`) check a request before its row exists.
 */
export const clashOf =
  <T, K extends string>(
    keys: UniqueKeys<T, K>,
    only: readonly K[] = namesOf(keys),
  ) =>
  <R extends T & { id: string }>(rows: readonly R[]) =>
  (row: Probe<T>): O.Option<Clash<R, K>> =>
    FPF.pipe(
      [...only],
      A.findFirstMap((key) =>
        FPF.pipe(
          O.fromNullable(keys[key].key(row)),
          O.chain((value) =>
            O.fromNullable(
              rows.find(
                (other) =>
                  other.id !== row.id && keys[key].key(other) === value,
              ),
            ),
          ),
          O.map((other) => ({ key, other })),
        ),
      ),
    );

/** `row` when no other of `rows` shares one of the keys, else the error of
 * the first it shares. */
export const ensureFree =
  <T, K extends string>(
    keys: UniqueKeys<T, K>,
    rows: readonly (T & { id: string })[],
  ) =>
  <P extends Probe<T>>(row: P): E.Either<Error, P> =>
    FPF.pipe(
      clashOf(keys)(rows)(row),
      O.match(
        () => E.right(row),
        ({ key }) => E.left(keys[key].error()),
      ),
    );

/**
 * The error of the first key two of `rows` share: what the database's
 * unique indexes refuse a write with, which a fake checks over its rows as
 * the write would leave them (`afterWrite`).
 */
export const repeatedKey =
  <T, K extends string>(keys: UniqueKeys<T, K>) =>
  (rows: Iterable<T>): O.Option<DomainError> => {
    const all = [...rows];
    return FPF.pipe(
      namesOf(keys),
      A.findFirst((name) => {
        const values = all
          .map(keys[name].key)
          .filter((value) => value !== null);
        return new Set(values).size < values.length;
      }),
      O.map((name) => keys[name].error()),
    );
  };

/** The rows as a write would leave them: `written` replacing the rows with
 * their ids, or added after them. */
export const afterWrite = <T extends { id: string }>(
  rows: Iterable<T>,
  written: readonly T[],
): T[] => {
  const ids = new Set(written.map(({ id }) => id));
  return [...[...rows].filter(({ id }) => !ids.has(id)), ...written];
};
