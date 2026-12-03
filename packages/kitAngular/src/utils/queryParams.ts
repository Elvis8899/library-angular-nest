type Param = string | number | boolean;

/** A query string's parameters as a screen may hold them: an optional one
 * may also be null or blank, as screens and forms hold "no filter" (the
 * contracts' `optionalParam` reads blank as none too). */
export type Sendable<Params> = {
  [Key in keyof Params]: undefined extends Params[Key]
    ? Params[Key] | null | ""
    : Params[Key];
};

const isSent = (value: unknown): value is Param | Date =>
  value !== undefined && value !== null && value !== "";

/** The parameters a query string sends, already typed by their route
 * (`ApiService`): one left out, null or blank isn't, so the API applies
 * its default; a moment (`Timestamp`, a `Date` as the contract reads it)
 * goes as its ISO text. */
export const sentParams = (params: object): Record<string, Param> =>
  Object.fromEntries(
    Object.entries(params)
      .filter((entry): entry is [string, Param | Date] => isSent(entry[1]))
      .map(([name, value]) => [
        name,
        value instanceof Date ? value.toISOString() : value,
      ]),
  );
