import { inject, Signal, signal } from "@angular/core";
import {
  catchError,
  Observable,
  ObservedValueOf,
  of,
  OperatorFunction,
} from "rxjs";
import type { ApiError } from "../errors/apiError";
import type { Logger } from "./logger";

/**
 * Where a failed request's message goes: the app's notifications. The app
 * provides it, as its own service when that has the method
 * (`{ provide: ErrorNotifier, useExisting: NotificationService }`).
 */
export abstract class ErrorNotifier {
  /** Shows an error's text, already in the screen's language. */
  abstract errorMessage(message: string): void;
}

/** Logs a failed request and shows the API's message (blank without one). */
export const reportError =
  (log: Logger, notify: ErrorNotifier) =>
  (error: ApiError | null): void => {
    log.error(error);
    notify.errorMessage(error?.message ?? "");
  };

/** A screen's load that fails as null, logged (and its message shown, given
 * the notifications). */
export const orNull = <T>(
  log: Logger,
  notify?: ErrorNotifier,
): OperatorFunction<T, T | null> =>
  catchError<T, Observable<null>>((error: ApiError | null) => {
    if (notify) reportError(log, notify)(error);
    else log.error(error);
    return of(null);
  });

/** True while a save's request is out; the button holds meanwhile. */
export type Saving = Signal<boolean> & {
  /**
   * Sends the request, unless one is still out. `done` gets the answer
   * (either's, for a save that edits or creates); a failure is logged and
   * its message shown (`ErrorNotifier`), unless `refused` handles it
   * (returning true).
   */
  run<R extends Observable<unknown>>(
    request: R,
    done: (value: ObservedValueOf<R>) => void,
    refused?: (error: ApiError) => boolean,
  ): void;
};

/** A save's requests: one at a time, and the API's message when one fails.
 * Call it in an injection context with an `ErrorNotifier`. */
export const injectSaving = (log: Logger): Saving => {
  const failed = reportError(log, inject(ErrorNotifier));
  const saving = signal(false);
  return Object.assign(saving.asReadonly(), {
    run: <R extends Observable<unknown>>(
      request: R,
      done: (value: ObservedValueOf<R>) => void,
      refused?: (error: ApiError) => boolean,
    ) => {
      if (saving()) return;
      saving.set(true);
      // Done before the handlers, which may send again (once confirmed)
      request.subscribe({
        // R's value, which subscribing to R as an Observable<unknown> loses
        next: (value) => {
          saving.set(false);
          done(value as ObservedValueOf<R>);
        },
        error: (error: ApiError | null) => {
          saving.set(false);
          if (error && refused?.(error)) return;
          failed(error);
        },
        complete: () => saving.set(false),
      });
    },
  });
};
