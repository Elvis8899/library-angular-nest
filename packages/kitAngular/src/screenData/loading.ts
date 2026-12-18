import { computed, Signal } from "@angular/core";
import { Observer } from "rxjs";
import type { TextKey, TextParams } from "../texts/textRegister";
import type { Logger } from "../utils/logger";
import { reportError } from "../utils/saving";
import type { Notifier } from "./notifier";

/** What a list subscribes a change to one of its rows with: once it's done,
 * the message (with its params) and the list's reload; a failure reported. */
export const afterChange =
  (log: Logger, notify: Notifier, reload: () => void) =>
  (message: TextKey, params?: TextParams): Partial<Observer<unknown>> => ({
    next: () => {
      notify.success(message, params);
      reload();
    },
    error: reportError(log, notify),
  });

/**
 * Values a screen shows together, each loaded as undefined (loading), null
 * (failed), then the value: undefined while any loads, null once one failed
 * and the others arrived, else all of them, for one `*appLoaded`.
 *
 *   readonly loaded = loadedTogether({ order: this.order, config: this.config });
 */
export const loadedTogether = <T extends Record<string, unknown>>(values: {
  [K in keyof T]: Signal<T[K] | null | undefined>;
}): Signal<T | null | undefined> =>
  computed(() => {
    const loaded = Object.entries(values).map(
      ([key, value]) => [key, (value as Signal<unknown>)()] as const,
    );
    if (loaded.some(([, value]) => value === undefined)) return undefined;
    if (loaded.some(([, value]) => value === null)) return null;
    return Object.fromEntries(loaded) as T;
  });
