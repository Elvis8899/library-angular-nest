import { formatDate } from "@angular/common";

/** Writes days or moments in a language, undefined before one is set. */
export type DateFormat<T> = (
  locale: string | undefined,
) => (value: T) => string;

// Angular's own, which every app has the data of
const unset = "en-US";

/** A day (yyyy-MM-dd) as the `date` pipe writes it: "13/11/2026" in
 * pt-BR. The app registers each locale's data (`registerLocaleData`). */
export const dayFormat: DateFormat<string> =
  (locale = unset) =>
  (day) =>
    formatDate(day, "shortDate", locale);

/** A moment as the `date` pipe writes it, in the browser's time zone:
 * "13/11/2026 14:30" in pt-BR. */
export const momentFormat: DateFormat<string | Date> =
  (locale = unset) =>
  (moment) =>
    formatDate(moment, "short", locale);
