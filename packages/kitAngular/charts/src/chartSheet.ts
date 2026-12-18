import type { ChartData } from "./chartData";

/** A chart's figures as a sheet for `saveSheets`
 * (`@elvis8899/kit-angular/xlsx`): a row per category, its notes last when
 * it has any, and a column per series, those hidden too. */
export const chartSheet = (
  name: string,
  { categories, series, notes = [] }: ChartData,
  headers: { category: string; notes: string },
): { name: string; rows: (string | number | null)[][] } => {
  const withNotes = notes.some(Boolean);
  return {
    name,
    rows: [
      [
        headers.category,
        ...series.map(({ label }) => label),
        ...(withNotes ? [headers.notes] : []),
      ],
      ...categories.map((category, index) => [
        category,
        ...series.map(({ values }) => values[index] ?? null),
        ...(withNotes ? [notes[index] || null] : []),
      ]),
    ],
  };
};
