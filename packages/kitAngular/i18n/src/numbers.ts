import { inject, InjectionToken, Pipe, PipeTransform } from "@angular/core";
import { injectCurrentLocale } from "./currentLocale";

/** Writes numbers in a language, undefined before one is set. */
export type NumberFormat = (
  locale: string | undefined,
) => (value: number) => string;

/** A currency as its language writes it, to the cent: `currencyFormat("BRL")`
 * gives "R$ 1.234,50". */
export const currencyFormat =
  (currency: string): NumberFormat =>
  (locale) => {
    const number = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    });
    return (value) => number.format(value);
  };

/** A number with its unit after it, held to it by a no-break space, so a
 * narrow cell never puts the unit on a line of its own: `unitFormat("Kz", 2)`
 * gives "1.234,50 Kz", and `unitFormat("Kz", 2, 4)` up to 4 decimals. */
export const unitFormat =
  (unit: string, decimals: number, upTo = decimals): NumberFormat =>
  (locale) => {
    const number = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: upTo,
    });
    return (value) => `${number.format(value)}\u00a0${unit}`;
  };

/** A quantity, up to 3 decimals: "1.234,5". */
export const qtyFormat: NumberFormat = (locale) => {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  return (value) => number.format(value);
};

/** Cubic metres, always to 3 decimals: "1,235 m³". */
export const volumeFormat = unitFormat("m³", 3);

/** How the app writes its money, the `money` pipe's and a report table's:
 * `{ provide: MONEY_FORMAT, useValue: currencyFormat("BRL") }`. */
export const MONEY_FORMAT = new InjectionToken<NumberFormat>("MONEY_FORMAT");

/** A format in the screen's language, following it: what a pipe of the app's
 * own (impure, as these are) writes with. Read in a template or a computed. */
export const injectNumberFormat = (
  format: NumberFormat,
): ((value: number) => string) => {
  const locale = injectCurrentLocale();
  // Built once per language
  let built:
    | { locale: string | undefined; write: (value: number) => string }
    | undefined;
  return (value) => {
    const current = locale();
    if (!built || built.locale !== current)
      built = { locale: current, write: format(current) };
    return built.write(value);
  };
};

// Impure, as the language can change while the value doesn't: reading its
// signal here makes the template follow it

/** `{{ book.price | money }}`, as the app writes its money (`MONEY_FORMAT`). */
@Pipe({ name: "money", pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly _write = injectNumberFormat(inject(MONEY_FORMAT));
  transform(value: number): string {
    return this._write(value);
  }
}

/** `{{ line.qty | qty }}`: up to 3 decimals, "1.234,5". */
@Pipe({ name: "qty", pure: false })
export class QtyPipe implements PipeTransform {
  private readonly _write = injectNumberFormat(qtyFormat);
  transform(value: number): string {
    return this._write(value);
  }
}

/** `{{ batch.volume | volume }}`: "1,235 m³". */
@Pipe({ name: "volume", pure: false })
export class VolumePipe implements PipeTransform {
  private readonly _write = injectNumberFormat(volumeFormat);
  transform(value: number): string {
    return this._write(value);
  }
}
