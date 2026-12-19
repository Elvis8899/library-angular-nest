/** A number written with these decimals, whatever it has: an amount. */
export interface CsvNumber {
  value: number;
  decimals: number;
}

/** A cell: text, a number (as it is, its decimals after a comma), one with
 * fixed decimals, or nothing. */
export type CsvCell = string | number | CsvNumber | null;

// What a spreadsheet reads as a formula, in full-width signs too, but for
// phones ("+55 11 91234-5678, +55 11 3333-4444") and numbers typed with
// their sign: with no letter they name no function and no other cell
const isFormula = (text: string): boolean =>
  /^[=+\-@＝＋－＠\t\r\n]/.test(text) && !/^[+-][\d\s().,;/+-]*$/.test(text);

const textOf = (cell: CsvCell): string => {
  if (cell === null) return "";
  if (typeof cell === "string") return isFormula(cell) ? `'${cell}` : cell;
  const digits =
    typeof cell === "number" ? String(cell) : cell.value.toFixed(cell.decimals);
  return digits.replace(".", ",");
};

const quoted = (text: string): string =>
  /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;

/**
 * Rows as a CSV file Excel in Portuguese opens as they are: separated by
 * semicolons, decimals after a comma, with the mark that tells it the file
 * is UTF-8. An empty row is a blank line. Text that would run as a formula
 * (`=`, `+`, `-` or `@` first) starts with a `'`, since what people typed
 * is in it.
 *
 *   csvFile([
 *     ["Data", "Cliente", "Valor"],
 *     ...sales.map(({ day, customer, cents }) => [
 *       csvDay(day), customer, { value: cents / 100, decimals: 2 },
 *     ]),
 *   ]);
 */
export const csvFile = (rows: readonly (readonly CsvCell[])[]): string =>
  `\uFEFF${rows
    .map((row) => `${row.map((cell) => quoted(textOf(cell))).join(";")}\r\n`)
    .join("")}`;

/** A day (yyyy-MM-dd) as a spreadsheet in Portuguese reads one:
 * 13/11/2026. */
export const csvDay = (day: string): string =>
  day.split("-").reverse().join("/");
