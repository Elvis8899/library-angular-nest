import { O, Ord, TE } from "../application/monads.js";
import {
  loadPage,
  validateMaybeRow,
  validateRows,
  type PageWindow,
  type Paginated,
  type RowValidator,
} from "./rows.js";

/**
 * The rows of an in-memory stand-in for a database repository (a port's
 * fake), kept by id in insertion order, and the helpers its methods are
 * written with. It answers no port method itself: a fake declares exactly
 * its port's, so a spec reaches only what a use case can, and seeds rows
 * with `given`.
 */
export abstract class FakeRows<Entity extends { id: string }> {
  protected readonly rows = new Map<string, Entity>();

  protected abstract readonly validate: RowValidator<Entity>;

  /** Rows as a spec has them, stored as they are (one with the same id
   * replaced): what the database already held. */
  given(...rows: readonly Entity[]): void {
    rows.forEach(this.store);
  }

  /** The rows it holds, in insertion order: what a spec checks a write
   * left. */
  held(): readonly Entity[] {
    return this.list();
  }

  /** Stores the row whole, replacing the one with its id. */
  protected store = (row: Entity): void => {
    this.rows.set(row.id, row);
  };

  /** `store` as a write: a fake's save that keeps the row as given. */
  protected saveRow = (row: Entity): TE.TaskEither<Error, void> => {
    this.store(row);
    return TE.of(undefined);
  };

  protected list(matches: (row: Entity) => boolean = () => true): Entity[] {
    return [...this.rows.values()].filter(matches);
  }

  protected first(matches: (row: Entity) => boolean): O.Option<Entity> {
    return O.fromNullable(this.list(matches)[0]);
  }

  /** The rows that match, each validated as a read would. */
  protected read = (
    matches: (row: Entity) => boolean = () => true,
  ): TE.TaskEither<Error, Entity[]> =>
    TE.fromEither(validateRows(this.validate)(this.list(matches)));

  /** The row with the id, validated as a read would. */
  protected readById = (id: string): TE.TaskEither<Error, O.Option<Entity>> =>
    TE.fromEither(validateMaybeRow(this.validate)(this.rows.get(id)));

  /** Paginates the rows that match, sorted by `order` when given. */
  protected pageOf(
    matches: (row: Entity) => boolean,
    order?: Ord.Ord<Entity>,
  ): (window: PageWindow) => TE.TaskEither<Error, Paginated<Entity>> {
    const selected = () => {
      const found = this.list(matches);
      return order ? found.sort(order.compare) : found;
    };
    return loadPage(
      {
        rows: ({ skip, take }) => TE.of(selected().slice(skip, skip + take)),
        total: () => TE.of(selected().length),
      },
      this.validate,
    );
  }
}
