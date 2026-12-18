import {
  chartPalette,
  seriesColor,
  shownSeries,
  type ChartData,
  type ChartSeries,
} from "./chartData";
import { buildChartOption } from "./chartOption";

interface BuiltSeries {
  id: string;
  type: string;
  color: string;
  stack?: string;
  yAxisIndex: number;
  showSymbol: boolean;
  lineStyle?: { type: string };
  markLine?: { data: { xAxis: string }[] };
  label?: {
    show: boolean;
    position: string;
    formatter: (param: { dataIndex: number }) => string;
  };
}

interface BuiltOption {
  series: BuiltSeries[];
  xAxis: { data: string[]; boundaryGap: boolean };
  yAxis: {
    name?: string;
    max?: number;
    axisLabel: { formatter: (v: number) => string };
  }[];
  tooltip: { formatter: (params: unknown[]) => string };
}

const produced: ChartSeries = {
  key: "produced",
  label: "Produzido",
  values: [1200.5, null, 3],
};
const stock: ChartSeries = {
  key: "stock",
  label: "Estoque <total>",
  values: [10, 20, 30],
  dashed: true,
  format: (v) => `${v} un`,
};
const data: ChartData = {
  categories: ["01/10", "02/10", "03/10"],
  series: [produced, stock],
  notes: ["", "Máquina parada & chuva\nFaltou luz", ""],
};

type Input = Parameters<typeof buildChartOption>[0];
const build = ({
  visible,
  ...overrides
}: Partial<Input> & { visible?: string[] }) => {
  const { series } = overrides.data ?? data;
  return buildChartOption({
    data,
    kind: "line",
    shown: series.filter(({ key }) => visible?.includes(key) ?? true),
    colors: chartPalette.light,
    locale: "pt-BR",
    ...overrides,
  }) as unknown as BuiltOption;
};

const param = (seriesIndex: number, value: number | null, dataIndex = 0) => ({
  dataIndex,
  seriesIndex,
  marker: "•",
  seriesName: data.series[seriesIndex].label,
  value,
});

describe("chartOption", () => {
  it("Should draw only the visible series, in the chart's kind", () => {
    // Act
    const option = build({ visible: ["stock"], kind: "bar" });
    // Assert
    expect(option.series.map((s) => s.id)).toEqual(["stock"]);
    expect(option.series[0].type).toBe("bar");
    expect(option.xAxis.boundaryGap).toBe(true);
  });

  it("Should keep each series' color whatever is hidden", () => {
    // Act
    const option = build({ visible: ["stock"], colors: chartPalette.dark });
    // Assert
    expect(option.series[0].color).toBe(chartPalette.dark[1]);
    expect(seriesColor(data.series, "produced", chartPalette.light)).toBe(
      chartPalette.light[0],
    );
  });

  it("Should take the first colour again after the last", () => {
    expect(seriesColor(data.series, "stock", ["red"])).toBe("red");
  });

  it("Should dash reference lines and let a series override the kind", () => {
    // Act
    const option = build({
      kind: "bar",
      data: { ...data, series: [{ ...produced, kind: "line" }, stock] },
    });
    // Assert
    expect(option.series[0].type).toBe("line");
    expect(option.series[0].lineStyle).toBeUndefined();
    expect(option.series[1].lineStyle).toEqual({ type: "dashed" });
  });

  it("Should mark the noted categories once, on the first series", () => {
    // Act
    const option = build({});
    // Assert
    expect(option.series[0].markLine?.data).toEqual([{ xAxis: "02/10" }]);
    expect(option.series[1].markLine).toBeUndefined();
  });

  it("Should mark nothing without notes", () => {
    // Act
    const option = build({ data: { ...data, notes: undefined } });
    // Assert
    expect(option.series[0].markLine).toBeUndefined();
  });

  it("Should hide the symbols of long ranges", () => {
    // Act
    const categories = Array.from({ length: 40 }, (_, i) => String(i));
    const option = build({ data: { ...data, categories } });
    // Assert
    expect(option.series[0].showSymbol).toBe(false);
    expect(build({}).series[0].showSymbol).toBe(true);
  });

  it("Should format the axis in the locale and name it", () => {
    // Act
    const option = build({ yAxisName: "m³" });
    // Assert
    expect(option.yAxis).toHaveLength(1);
    expect(option.yAxis[0].name).toBe("m³");
    expect(option.yAxis[0].axisLabel.formatter(1234.5)).toBe("1.234,5");
  });

  it("Should read the right series on a second axis", () => {
    // Act
    const option = build({
      data: {
        ...data,
        series: [produced, { ...stock, right: true }],
        rightAxis: { name: "%", max: 100 },
      },
    });
    // Assert
    expect(option.series.map((s) => s.yAxisIndex)).toEqual([0, 1]);
    expect(option.yAxis[1].name).toBe("%");
    expect(option.yAxis[1].max).toBe(100);
    expect(option.yAxis[1].axisLabel.formatter(12.5)).toBe("12,5");
  });

  it("Should keep a right series on the only axis when there's no second", () => {
    // Act
    const option = build({
      data: { ...data, series: [{ ...produced, right: true }, stock] },
    });
    // Assert
    expect(option.series.map((s) => s.yAxisIndex)).toEqual([0, 0]);
  });

  it("Should show each value with its unit, escaped, and the note", () => {
    // Arrange
    const { formatter } = build({}).tooltip;
    // Act
    const text = formatter([param(0, null, 1), param(1, 20, 1)]);
    // Assert
    expect(text).toBe(
      "02/10<br/>•Produzido: <b>—</b><br/>•Estoque &lt;total&gt;: <b>20 un</b>" +
        "<br/>✎ Máquina parada &amp; chuva<br/>✎ Faltou luz",
    );
  });

  it("Should format values without a format in the locale", () => {
    // Arrange
    const { formatter } = build({}).tooltip;
    // Act
    const text = formatter([param(0, 1200.5)]);
    // Assert
    expect(text).toBe("01/10<br/>•Produzido: <b>1.200,5</b>");
    expect(formatter([])).toBe("");
  });

  describe("stack totals", () => {
    const stacked: ChartData = {
      categories: ["01/10", "02/10"],
      series: [
        { key: "a", label: "A", values: [1000, null], stack: "p" },
        { key: "b", label: "B", values: [2.5, null], stack: "p" },
        { key: "line", label: "Linha", values: [7, 8], kind: "line" },
      ],
      stackTotal: { label: "Total <un>", onBars: true },
    };
    const buildStacked = (data: ChartData, visible = ["a", "b", "line"]) =>
      build({ data, kind: "bar", visible });
    const stackedParam = (seriesIndex: number, value: number | null) => ({
      dataIndex: 0,
      seriesIndex,
      marker: "•",
      seriesName: stacked.series[seriesIndex].label,
      value,
    });

    it("Should add the shown stacks' total to the tooltip", () => {
      // Arrange
      const { formatter } = buildStacked(stacked).tooltip;
      // Act
      const text = formatter([stackedParam(0, 1000), stackedParam(1, 2.5)]);
      // Assert
      expect(text).toBe(
        "01/10<br/>•A: <b>1.000</b><br/>•B: <b>2,5</b><br/>Total &lt;un&gt;: <b>1.002,5</b>",
      );
    });

    it("Should label the total over the last shown stacked bar, blank at zero", () => {
      // Act
      const { series } = buildStacked(stacked, ["a", "line"]);
      // Assert
      expect(series[1].label).toBeUndefined();
      const label = series[0].label;
      expect(label?.position).toBe("top");
      expect(label?.formatter({ dataIndex: 0 })).toBe("1.000");
      expect(label?.formatter({ dataIndex: 1 })).toBe("");
    });

    it("Should leave the bars unlabeled unless asked, the tooltip still totaling", () => {
      // Act
      const option = buildStacked({
        ...stacked,
        stackTotal: { label: "Total" },
      });
      // Assert
      expect(option.series.every((s) => s.label === undefined)).toBe(true);
      expect(option.tooltip.formatter([stackedParam(0, 1000)])).toContain(
        "Total: <b>1.002,5</b>",
      );
    });

    it("Should total nothing without a shown stack", () => {
      // Act
      const option = buildStacked(stacked, ["line"]);
      // Assert
      expect(option.series[0].label).toBeUndefined();
      expect(
        option.tooltip.formatter([{ ...stackedParam(2, 7), seriesIndex: 0 }]),
      ).not.toContain("Total");
    });
  });

  it("Should take a series as shown unless chosen otherwise", () => {
    const off = { ...stock, defaultOn: false };
    const shown = (choices: Record<string, boolean>) =>
      shownSeries({ ...data, series: [produced, off] }, choices).map(
        ({ key }) => key,
      );
    expect(shown({})).toEqual(["produced"]);
    expect(shown({ produced: false, stock: true })).toEqual(["stock"]);
  });
});
