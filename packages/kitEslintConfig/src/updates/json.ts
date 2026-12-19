// What a parsed file or an answer holds, read without trusting its shape:
// anything else than what's asked for reads as empty

export const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : {};

export const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

export const text = (value: unknown): string =>
  typeof value === "string" ? value : "";
