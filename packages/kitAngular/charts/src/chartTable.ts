import {
  chartNumber,
  stackTotals,
  valueFormat,
  type ChartData,
  type ChartSeries,
} from "./chartData";

/** A chart's figures as they're read, each with its unit. */
export interface ChartTable {
  headings: string[];
  rows: { category: string; values: string[]; note: string }[];
  noted: boolean;
}

/** The series shown as a table: a column each, then the stacks' total. */
export const chartTable = (
  data: ChartData,
  shown: readonly ChartSeries[],
  locale: string | undefined,
): ChartTable => {
  const { categories, notes = [] } = data;
  const number = chartNumber(locale);
  const write = valueFormat(number);
  const totals = stackTotals(data, shown);
  return {
    headings: [
      ...shown.map(({ label }) => label),
      ...(totals ? [totals.label] : []),
    ],
    rows: categories.map((category, index) => ({
      category,
      values: [
        ...shown.map((series) => write(series)(series.values[index])),
        ...(totals ? [number.format(totals.values[index])] : []),
      ],
      note: notes[index] ?? "",
    })),
    noted: notes.some(Boolean),
  };
};
