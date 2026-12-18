import { filter, merge, Observable } from "rxjs";
import type { ApiRegister } from "../api/apiRoutes";

/**
 * A change the API announces: its resource, and what narrows it (a record's
 * key, a section). The app registers its contracts' own beside its routes:
 *
 *   interface ApiRegister {
 *     routes: ApiRoutes;
 *     change: ResourceChange;
 *   }
 */
export type Change = ApiRegister extends {
  change: infer Registered extends { resource: string };
}
  ? Registered
  : { resource: string };

/**
 * Tells screens what changed, so they load it again: the app's live updates
 * (`{ provide: LiveChanges, useExisting: LiveUpdatesService }`).
 */
export abstract class LiveChanges {
  /** The changes of a resource, and one with nothing but it when some may
   * have been missed (after a reconnection). */
  abstract changes(resource: Change["resource"]): Observable<Change>;
}

type Narrowing = Exclude<keyof Change, "resource">;

/**
 * What a screen's data watches: a resource, or with some of its change's
 * other fields, read as each change arrives, only the changes of those
 * values or of none in particular:
 *
 *   watch: [RESOURCE.BOOKS, { resource: RESOURCE.USERS, key: this.id }]
 */
export type Watched =
  | Change["resource"]
  | ({ resource: Change["resource"] } & {
      [Field in Narrowing]?: () => Change[Field] | null;
    });

/** The changes of what's watched. */
export const changesOf = (
  live: LiveChanges,
  watched: readonly Watched[],
): Observable<Change> =>
  merge(
    ...watched.map((each) => {
      if (typeof each === "string") return live.changes(each);
      const { resource, ...fields } = each;
      const wanted = Object.entries<(() => unknown) | undefined>(fields);
      return live.changes(resource).pipe(
        filter((change) => {
          const told = new Map<string, unknown>(Object.entries(change));
          return wanted.every(
            ([field, value]) =>
              !value || !told.get(field) || told.get(field) === value(),
          );
        }),
      );
    }),
  );
