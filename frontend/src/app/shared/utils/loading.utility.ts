import { Signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ErrorNotifier, Logger, orNull } from "@elvis8899/kit-angular";
import {
  merge,
  Observable,
  OperatorFunction,
  pipe,
  startWith,
  switchMap,
} from "rxjs";

/** A screen's load as `*appLoaded` reads it: undefined while it loads, then
 * the value, or null when it fails. */
export const loading = <T>(
  log: Logger,
  notify?: ErrorNotifier,
): OperatorFunction<T, T | null | undefined> =>
  pipe(startWith(undefined), orNull<T | undefined>(log, notify));

/** A screen's load, made again whenever a trigger fires (a live change, a
 * reload): undefined while the first one loads, then the value, or null when
 * it fails. Built in an injection context, as `toSignal` is. */
export const reloaded = <T>(
  triggers: readonly Observable<unknown>[],
  request: () => Observable<T>,
  log: Logger,
  notify?: ErrorNotifier,
): Signal<T | null | undefined> =>
  toSignal(
    merge(...triggers).pipe(
      startWith(null),
      switchMap(() => request().pipe(orNull(log, notify))),
    ),
  );
