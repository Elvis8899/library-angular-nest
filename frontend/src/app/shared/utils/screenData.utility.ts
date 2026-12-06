import { computed, inject, InjectionToken, Signal } from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import {
  LiveUpdatesService,
  RESOURCE,
} from "@app/services/liveUpdates.service";
import { NotificationService } from "@app/services/notification.service";
import { TranslationKey } from "@app/shared/i18n/translations/translationKey";
import { afterChange } from "@app/shared/utils/loading.utility";
import { Logger, orNull } from "@elvis8899/kit-angular";
import {
  EMPTY,
  filter,
  map,
  merge,
  Observable,
  Observer,
  of,
  startWith,
  Subject,
  switchMap,
  timer,
} from "rxjs";

/** A resource whose changes reload the data; with `key`, only the changes
 * of that record (or of none in particular). */
export type Watched =
  RESOURCE | { resource: RESOURCE; key: () => string | null | undefined };

interface Params<P> {
  params: () => P;
  /** Whether a change of params keeps the value shown until the new one
   * arrives (another page of the same list), rather than blanking it:
   * blanking shortens the page, and the browser's scroll anchoring then
   * jumps to what's below. */
  keep?: (before: P, after: P) => boolean;
}

interface Source {
  /** The resources whose changes load it again (and every one after the
   * socket reconnects). */
  watch?: readonly Watched[];
  /** Its failure only logged, without a message: a part the screen goes on
   * without. */
  quiet?: true;
  /** Waits longer for the changes to settle, in ms (changeSettleMs by
   * default): a heavy screen several people's saves reach at once. */
  debounce?: number;
}

/**
 * A screen's data: undefined while it first loads (and after its
 * parameters change, unless `keep` says to keep it), then the value, or
 * null when it failed. A change
 * or `reload()` loads it again and keeps the value meanwhile.
 */
export type ScreenData<T> = Signal<T | null | undefined> & {
  /** Loads again: after a write this screen made. */
  reload(): void;
  /** What a write from this screen subscribes with: once it's done, the
   * message (with its params) and a reload; a failure reported. */
  changed(
    message: TranslationKey,
    params?: Record<string, unknown>,
  ): Partial<Observer<unknown>>;
};

/**
 * How long a change waits, in ms, for what may follow it: the reload after
 * this screen's own save (whose echo the socket usually brings first), or
 * the other changes the same save announced. One load for all of them.
 */
export const changeSettleMs = 500;

/** The wait screens give a change: changeSettleMs in the app
 * (app.config.ts), 0 in specs, which load at once (testSetup.ts). */
export const CHANGE_SETTLE_MS = new InjectionToken<number>("ChangeSettleMs");

/**
 * When data loads again: once its changes settle (CHANGE_SETTLE_MS, or a
 * longer `wait`), and at once on a reload, which ends the wait of the
 * changes before it, since its load covers them. Built in an injection
 * context; what a screen not built on injectScreenData reloads on:
 *
 *   injectReloads(live.changes(RESOURCE.USERS), this._reload)
 *     .pipe(startWith(null), switchMap(() => load()))
 */
export const injectReloads = (
  changes: Observable<unknown>,
  reloads: Observable<unknown> = EMPTY,
  wait?: number,
): Observable<unknown> => {
  const settle = wait ?? inject(CHANGE_SETTLE_MS);
  return merge(
    changes.pipe(map(() => (settle === 0 ? of(null) : timer(settle)))),
    reloads.pipe(map(() => of(null))),
  ).pipe(switchMap((trigger) => trigger));
};

const changesOf = (
  live: LiveUpdatesService,
  watched: readonly Watched[],
): Observable<unknown> =>
  merge(
    ...watched.map((each) =>
      typeof each === "string"
        ? live.changes(each)
        : live
            .changes(each.resource)
            .pipe(filter(({ key }) => !key || key === each.key())),
    ),
  );

/**
 * A screen's data, loaded at once and again on its resources' changes,
 * its failure logged and its message shown. Built in an injection context.
 *
 *   readonly users = injectScreenData(log, {
 *     watch: [RESOURCE.USERS],
 *     load: () => this._api.get("users"),
 *   });
 *
 * With `params`, a load per value, made again when it changes:
 *
 *   readonly user = injectScreenData(log, {
 *     watch: [{ resource: RESOURCE.USERS, key: this.id }],
 *     params: () => this.id(),
 *     load: (id) => this._api.get("users/:id", { params: { id } }),
 *   });
 */
export function injectScreenData<T, P>(
  log: Logger,
  source: Source & Params<P> & { load: (params: P) => Observable<T> },
): ScreenData<T>;
export function injectScreenData<T>(
  log: Logger,
  source: Source & { load: () => Observable<T> },
): ScreenData<T>;
export function injectScreenData<T, P>(
  log: Logger,
  source: Source & Partial<Params<P>> & { load: (params: P) => Observable<T> },
): ScreenData<T> {
  const notify = inject(NotificationService);
  const watched = source.watch ?? [];
  // The socket only when something is watched
  const changes =
    watched.length === 0
      ? EMPTY
      : changesOf(inject(LiveUpdatesService), watched);
  const reloads = new Subject<void>();
  const triggers = injectReloads(changes, reloads, source.debounce);
  const params: Observable<P> = source.params
    ? toObservable(computed(source.params))
    : of(undefined as P);
  let shown: { params: P } | undefined;
  const value = toSignal(
    params.pipe(
      switchMap((each) => {
        const loads = triggers.pipe(
          startWith(null),
          switchMap(() =>
            source
              .load(each)
              .pipe(orNull(log, source.quiet ? undefined : notify)),
          ),
        );
        const kept = shown && source.keep?.(shown.params, each);
        shown = { params: each };
        return kept ? loads : loads.pipe(startWith(undefined));
      }),
    ),
    { initialValue: undefined },
  );
  const reload = () => reloads.next();
  return Object.assign(value, {
    reload,
    changed: afterChange(log, notify, reload),
  });
}
