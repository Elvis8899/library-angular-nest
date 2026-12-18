import { InjectionToken } from "@angular/core";
import type { ColorScheme } from "@elvis8899/kit-angular";

/** How a chart draws its series. */
export type ChartKind = "line" | "bar";

/** A line or the bars of a chart. */
export interface ChartSeries {
  /** Stable across loads: the picker remembers it. */
  key: string;
  /** Shown in the picker and the tooltip, already translated. */
  label: string;
  /** One per category; null leaves a gap. */
  values: readonly (number | null)[];
  /** How a value reads in the tooltip, with its unit ("12,5 m³"). */
  format?: (value: number) => string;
  /** Overrides the chart's kind, e.g. a line over bars. */
  kind?: ChartKind;
  /** Read on the right axis (`ChartData.rightAxis`), for another unit. */
  right?: boolean;
  /** A reference line, such as the stock over the production. */
  dashed?: boolean;
  /** Bars with the same stack are piled up. */
  stack?: string;
  /** The picker's heading for it, already translated; none: the first row. */
  group?: string;
  /** Shown until the user picks otherwise (true by default). */
  defaultOn?: boolean;
}

/** What a chart shows: a value per category of each series. */
export interface ChartData {
  /** The x axis, already formatted (days, weeks, months). */
  categories: readonly string[];
  series: readonly ChartSeries[];
  /** A day note per category ("" for none), marked ✎. */
  notes?: readonly string[];
  /** The axis of the `right` series: its name and range; `scale` leaves
   * zero out, so a large value's change shows. */
  rightAxis?: { name?: string; min?: number; max?: number; scale?: boolean };
  /** The stacked bars' sum per category, of the series shown: a line of
   * its own in the tooltip, named `label`, and over each bar when
   * `onBars` (for ranges short enough not to crowd them). */
  stackTotal?: { label: string; onBars?: boolean };
}

/** The series' colours in each scheme, in order of use, the first again
 * after the last. */
export type ChartPalette = Readonly<Record<ColorScheme, readonly string[]>>;

/** The colours unless the app gives its own: distinguishable in both
 * schemes, the dark ones lighter to read on the dark surface. */
export const chartPalette: ChartPalette = {
  light: [
    "#1a73e8",
    "#137333",
    "#b06000",
    "#c5221f",
    "#9334e6",
    "#007b83",
    "#e52592",
    "#5f6368",
  ],
  dark: [
    "#8ab4f8",
    "#81c995",
    "#fdd663",
    "#f28b82",
    "#c58af9",
    "#78d9ec",
    "#ff8bcb",
    "#bdc1c6",
  ],
};

/** The charts' colours, an app's brand's for one:
 * `{ provide: CHART_PALETTE, useValue: { light: […], dark: […] } }`. */
export const CHART_PALETTE = new InjectionToken<ChartPalette>("CHART_PALETTE", {
  providedIn: "root",
  factory: () => chartPalette,
});

/** A series' colour: the same in the picker and the chart, whichever are
 * shown. */
export const seriesColor = (
  series: readonly ChartSeries[],
  key: string,
  colors: readonly string[],
): string => colors[series.findIndex((s) => s.key === key) % colors.length];

/** The series shown: those the user chose, else those on by default. */
export const shownSeries = (
  { series }: ChartData,
  choices: Readonly<Record<string, boolean>>,
): ChartSeries[] => series.filter((s) => choices[s.key] ?? s.defaultOn ?? true);

/** How each series' values read, with their units. */
export const valueFormat =
  (number: Intl.NumberFormat) =>
  ({ format }: ChartSeries) =>
  (value: number | null | undefined): string =>
    typeof value === "number"
      ? (format ?? ((v: number) => number.format(v)))(value)
      : "—";

/** A chart's numbers where a series has no format: up to 3 decimals. */
export const chartNumber = (locale: string | undefined): Intl.NumberFormat =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });

export interface StackTotals {
  label: string;
  onBars?: boolean;
  /** One per category. */
  values: readonly number[];
}

/** Each category's sum of the stacked series shown; none without
 * `stackTotal` or a stacked series. */
export const stackTotals = (
  { stackTotal, categories }: ChartData,
  shown: readonly ChartSeries[],
): StackTotals | null => {
  const stacked = shown.filter((s) => s.stack);
  return stackTotal && stacked.length
    ? {
        ...stackTotal,
        values: categories.map((_, index) =>
          stacked.reduce((sum, s) => sum + (s.values[index] ?? 0), 0),
        ),
      }
    : null;
};
