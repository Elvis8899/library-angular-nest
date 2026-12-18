import { escapeHtml } from "@elvis8899/kit-angular/files";
import type { EChartsCoreOption } from "echarts/core";
import {
  chartNumber,
  seriesColor,
  stackTotals,
  valueFormat,
  type ChartData,
  type ChartKind,
  type ChartSeries,
  type StackTotals,
} from "./chartData";

export interface ChartOptionInput {
  data: ChartData;
  kind: ChartKind;
  shown: readonly ChartSeries[];
  colors: readonly string[];
  locale: string | undefined;
  yAxisName?: string;
}

const noteMark = "✎";

interface AxisTooltipParam {
  dataIndex: number;
  seriesIndex: number;
  marker: string;
  seriesName: string;
  value: number | null;
}

// The day notes, once: a dashed line and ✎ over each noted category
const notesLine = (data: ChartData) => {
  const marks = (data.notes ?? []).flatMap((note, index) =>
    note ? [{ xAxis: data.categories[index] }] : [],
  );
  return marks.length
    ? {
        silent: true,
        symbol: "none",
        lineStyle: { type: "dashed", width: 1, opacity: 0.6 },
        label: { formatter: noteMark, position: "end" },
        data: marks,
      }
    : undefined;
};

// The totals over the last stacked series' bars, blank where nothing was
const totalLabel = (totals: readonly number[], number: Intl.NumberFormat) => ({
  show: true,
  position: "top",
  formatter: ({ dataIndex }: { dataIndex: number }) =>
    totals[dataIndex] ? number.format(totals[dataIndex]) : "",
});

const chartSeries = (
  { data, kind, shown, colors }: ChartOptionInput,
  totals: StackTotals | null,
  number: Intl.NumberFormat,
) => {
  const notes = notesLine(data);
  const lastStacked = shown.reduce(
    (last, s, index) => (s.stack ? index : last),
    -1,
  );
  return shown.map((s, index) => ({
    id: s.key,
    name: s.label,
    type: s.kind ?? kind,
    data: [...s.values],
    color: seriesColor(data.series, s.key, colors),
    stack: s.stack,
    yAxisIndex: s.right && data.rightAxis ? 1 : 0,
    showSymbol: data.categories.length <= 31,
    lineStyle: s.dashed ? { type: "dashed" } : undefined,
    markLine: index === 0 ? notes : undefined,
    label:
      totals?.onBars && index === lastStacked
        ? totalLabel(totals.values, number)
        : undefined,
  }));
};

// The values with their units, and the category's note: a ✎ line per
// note, the period's several on lines of their own
const tooltipFormatter =
  (
    data: ChartData,
    formats: readonly ((value: number | null) => string)[],
    totals: StackTotals | null,
    number: Intl.NumberFormat,
  ) =>
  (params: AxisTooltipParam[]) => {
    const [first] = params;
    if (!first) return "";
    const lines = params.map(
      (p) =>
        `${p.marker}${escapeHtml(p.seriesName)}: <b>${escapeHtml(
          formats[p.seriesIndex](p.value),
        )}</b>`,
    );
    const totalLine = totals
      ? [
          `${escapeHtml(totals.label)}: <b>${number.format(
            totals.values[first.dataIndex],
          )}</b>`,
        ]
      : [];
    const note = data.notes?.[first.dataIndex];
    const noteLines = note
      ? note.split("\n").map((line) => `${noteMark} ${escapeHtml(line)}`)
      : [];
    return [
      escapeHtml(data.categories[first.dataIndex]),
      ...lines,
      ...totalLine,
      ...noteLines,
    ].join("<br/>");
  };

// The values' axis, and the right one when a series reads on it
const yAxes = (
  { rightAxis }: ChartData,
  name: string | undefined,
  number: Intl.NumberFormat,
) => {
  const axisLabel = { formatter: (v: number) => number.format(v) };
  return [
    { type: "value", name, axisLabel },
    ...(rightAxis
      ? [
          {
            type: "value",
            ...rightAxis,
            splitLine: { show: false },
            axisLabel,
          },
        ]
      : []),
  ];
};

/** The ECharts option for the visible series, notes marked ✎. */
export const buildChartOption = (
  input: ChartOptionInput,
): EChartsCoreOption => {
  const { data, kind, shown, locale, yAxisName } = input;
  const number = chartNumber(locale);
  const formats = shown.map(valueFormat(number));
  const totals = stackTotals(data, shown);
  return {
    backgroundColor: "transparent",
    animation: false,
    // The axis labels inside the box: ECharts 6's form of containLabel,
    // which it warns about without LegacyGridContainLabel
    grid: {
      left: 8,
      right: 16,
      top: 32,
      bottom: 8,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    tooltip: {
      trigger: "axis",
      confine: true,
      formatter: tooltipFormatter(data, formats, totals, number),
      extraCssText: "max-width: 320px; white-space: normal;",
    },
    xAxis: {
      type: "category",
      data: [...data.categories],
      boundaryGap: shown.some((s) => (s.kind ?? kind) === "bar"),
    },
    yAxis: yAxes(data, yAxisName, number),
    series: chartSeries(input, totals, number),
  };
};
