/** A form's starting values from the record it edits: the record's value
 * for a field, or the blank given while adding (no record) or where the
 * record has none. */
export const startFrom =
  <R extends object>(record: R | null | undefined) =>
  <K extends keyof R, B>(key: K, blank: B): NonNullable<R[K]> | B =>
    record?.[key] ?? blank;
