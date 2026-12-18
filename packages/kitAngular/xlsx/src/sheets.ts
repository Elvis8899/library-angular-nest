import { saveFile } from "@elvis8899/kit-angular/files";
import { dayFormat, momentFormat } from "@elvis8899/kit-angular/i18n";
import { writeXlsx, type XlsxCell, type XlsxSheet } from "./writeXlsx";

const xlsxType =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** A sheet's column: its header, already translated, and its cell. */
export interface SheetColumn<T> {
  header: string;
  value: (row: T) => XlsxCell;
  /** The decimals its numbers show: 2 for money ("1.234,50" in pt-BR). */
  decimals?: number;
}

/** A sheet of `rows`, its first row the columns' headers: what a list
 * shows, its numbers still numbers. */
export const sheetOf = <T>(
  name: string,
  columns: readonly SheetColumn<T>[],
  rows: readonly T[],
): XlsxSheet => ({
  name,
  rows: [
    columns.map(({ header }) => header),
    ...rows.map((row) => columns.map(({ value }) => value(row))),
  ],
  decimals: columns.map(({ decimals }) => decimals),
});

/** A day (yyyy-MM-dd) as the screen writes it (`dayFormat`), empty for
 * none. */
export const dayCell = (
  day: string | null,
  locale: string | undefined,
): XlsxCell => (day ? dayFormat(locale)(day) : null);

/** A moment as the screen writes it (`momentFormat`), empty for none. */
export const momentCell = (
  moment: string | Date | null,
  locale: string | undefined,
): XlsxCell => (moment ? momentFormat(locale)(moment) : null);

/** Hands the browser the sheets as an Excel file named for the list and,
 * after it, its period: `saveSheets([sheet], "saidas", from, to)` saves
 * saidas_2026-11-01_2026-11-13.xlsx. */
export const saveSheets = (
  sheets: readonly XlsxSheet[],
  name: string,
  ...period: readonly string[]
): void => {
  // A copy on an ArrayBuffer of its own, as Blob wants
  const bytes = new Uint8Array(writeXlsx(sheets));
  saveFile(
    new Blob([bytes], { type: xlsxType }),
    `${[name, ...period].join("_")}.xlsx`,
  );
};
