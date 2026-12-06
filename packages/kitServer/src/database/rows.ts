import { A, E, FPF, O, TE } from "../application/monads.js";

/** A page of a list, as a paginated read answers it. */
export interface Paginated<T> {
  count: number;
  limit: number;
  page: number;
  data: T[];
}

/** A page's window: its number, its size and the rows before it. An app's
 * paging parameters (`{ ...window, query }`) are one. */
export interface PageWindow {
  page: number;
  limit: number;
  offset: number;
}

/** A row read from storage, checked: the entity, or why it isn't one
 * (`validateFromUnknown(Entity, "Entity")`). */
export type RowValidator<T> = (row: unknown) => E.Either<Error, T>;

/** Validates every row, failing on the first one that doesn't match. */
export const validateRows =
  <T>(validate: RowValidator<T>) =>
  (rows: readonly unknown[]): E.Either<Error, T[]> =>
    A.traverse(E.Applicative)(validate)([...rows]);

/** Validates a row that may be missing: null/undefined becomes `none`. */
export const validateMaybeRow =
  <T>(validate: RowValidator<T>) =>
  (row: unknown): E.Either<Error, O.Option<T>> =>
    row === null || row === undefined
      ? E.right(O.none)
      : FPF.pipe(validate(row), E.map(O.some));

/** Where a page's rows and the total come from. */
export interface PageSource {
  rows: (window: {
    skip: number;
    take: number;
  }) => TE.TaskEither<Error, unknown[]>;
  total: () => TE.TaskEither<Error, number>;
}

/** Loads one page of rows, validated, and the total row count, in
 * parallel. */
export const loadPage =
  <T>(source: PageSource, validate: RowValidator<T>) =>
  ({ page, limit, offset }: PageWindow): TE.TaskEither<Error, Paginated<T>> =>
    FPF.pipe(
      TE.Do,
      TE.apS(
        "data",
        FPF.pipe(
          source.rows({ skip: offset, take: limit }),
          TE.chainEitherK(validateRows(validate)),
        ),
      ),
      TE.apS("count", source.total()),
      TE.map(({ data, count }) => ({ data, count, page, limit })),
    );
