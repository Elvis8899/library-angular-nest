import { signal } from "@angular/core";
import {
  BrowserLogin,
  Logger,
  ThemeService,
  type ColorScheme,
} from "@elvis8899/kit-angular";
import {
  blockStorage,
  createHostFactory,
  type SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { chartTesting } from "@elvis8899/kit-angular-testing/charts";
import { drawnPrintDocument } from "@elvis8899/kit-angular/files";
import { provideKitTexts } from "@elvis8899/kit-angular/i18n";
import { provideTranslateService } from "@ngx-translate/core";
import { getInstanceByDom } from "echarts/core";
import { specTexts } from "../../src/testing/specTexts";
import { ChartComponent } from "./chart.component";
import { CHART_PALETTE, chartPalette, type ChartData } from "./chartData";
import type * as engine from "./chartEngine";
import { CHART_ENGINE, engineLoader, loadCharts } from "./loadCharts";

interface DrawnOption {
  series: { id: string; color: string }[];
}

const data: ChartData = {
  categories: ["01/10", "02/10"],
  series: [
    { key: "made", label: "Feito", values: [1000, 2] },
    { key: "stock", label: "Estoque", values: [5, 6], dashed: true },
    {
      key: "wood",
      label: "Madeira",
      values: [0.5, 0.25],
      group: "Materiais",
      defaultOn: false,
    },
  ],
};

describe("ChartComponent", () => {
  const charts = chartTesting();
  // The entry's own copy here, which chartTesting doesn't load
  beforeAll(() => loadCharts());

  let spectator: SpectatorHost<ChartComponent, { data: ChartData }>;
  const colorScheme = signal<ColorScheme>("light");
  const accountId = signal<string | null>("ana");
  const createHost = createHostFactory({
    component: ChartComponent,
    providers: [
      provideTranslateService(),
      { provide: ThemeService, useValue: { colorScheme } },
      { provide: BrowserLogin, useValue: { accountId } },
    ],
  });
  const create = (chartData = data, inputs = "") =>
    createHost(`<app-chart ${inputs} [data]="data" chartId="stock" />`, {
      hostProps: { data: chartData },
    });

  const canvas = () => spectator.get<HTMLDivElement>(".canvas");
  const chart = () => getInstanceByDom(canvas());
  const drawn = () => (chart()!.getOption() as unknown as DrawnOption).series;
  const drawnSeries = () => drawn().map(({ id }) => id);
  const checkbox = (key: string) =>
    spectator.get(`input[name='series-${key}']`);
  const cells = (selector: string) =>
    spectator.queryAll(selector).map((cell) => cell.textContent?.trim());

  beforeEach(() => {
    localStorage.clear();
    colorScheme.set("light");
    accountId.set("ana");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("Should draw the series shown by default, and offer the others", () => {
    // Act
    spectator = create();
    // Assert
    expect(drawnSeries()).toEqual(["made", "stock"]);
    expect(checkbox("wood")).not.toBeChecked();
    expect(spectator.query(".heading")).toHaveText("Materiais");
    expect(spectator.queryAll(".swatch.dashed")).toHaveLength(1);
  });

  it("Should show and hide a series, and remember it per account and chart", () => {
    // Arrange
    spectator = create();
    // Act
    spectator.click(checkbox("wood"));
    spectator.click(checkbox("made"));
    // Assert
    expect(drawnSeries()).toEqual(["stock", "wood"]);
    expect(JSON.parse(localStorage.getItem("chartSeries:ana:stock")!)).toEqual({
      wood: true,
      made: false,
    });
    // Act: another account's, then nobody's
    accountId.set("bia");
    spectator.detectChanges();
    expect(drawnSeries()).toEqual(["made", "stock"]);
    accountId.set(null);
    spectator.detectChanges();
    spectator.click(checkbox("made"));
    // Assert
    expect(localStorage.getItem("chartSeries:stock")).toBe('{"made":false}');
  });

  it.each([
    ["the remembered choice", '{"stock":false}', ["made"]],
    ["the default without one it can read", "[oops", ["made", "stock"]],
    ["the default for a value that's no choice", "null", ["made", "stock"]],
  ])("Should start from %s", (_, stored, expected) => {
    localStorage.setItem("chartSeries:ana:stock", stored);
    spectator = create();
    expect(drawnSeries()).toEqual(expected);
  });

  it("Should still toggle when storage is blocked", () => {
    spectator = create();
    blockStorage();
    spectator.click(checkbox("stock"));
    expect(drawnSeries()).toEqual(["made"]);
  });

  it("Should ask for a series when every one is hidden", () => {
    // Arrange
    spectator = create();
    // Act
    spectator.click(checkbox("made"));
    spectator.click(checkbox("stock"));
    // Assert
    expect(spectator.query(".message")).toHaveText("chart.pickOne");
    expect(canvas().hidden).toBe(true);
    expect(spectator.query("table")).not.toExist();
  });

  it("Should have no picker for a single series", () => {
    spectator = create({ ...data, series: [data.series[0]] });
    expect(spectator.query(".picker")).not.toExist();
  });

  it("Should say its figures to a screen reader, as the series shown", () => {
    // Arrange
    spectator = create({ ...data, notes: ["", "Faltou luz"] });
    // Assert
    expect(canvas()).toHaveAttribute("aria-hidden", "true");
    expect(spectator.query(".figures")).toHaveClass("unseen");
    expect(spectator.query("caption")).toHaveText("Feito, Estoque");
    expect(cells("thead th")).toEqual([
      "chart.category",
      "Feito",
      "Estoque",
      "chart.notes",
    ]);
    expect(cells("tbody tr:first-child > *")).toEqual([
      "01/10",
      "1,000",
      "5",
      "",
    ]);
    expect(cells("tbody tr:last-child > *")).toEqual([
      "02/10",
      "2",
      "6",
      "Faltou luz",
    ]);
    // Act
    spectator.click(checkbox("made"));
    // Assert
    expect(cells("tbody tr:first-child > *")).toEqual(["01/10", "5", ""]);
  });

  it("Should take its name from the screen, and have no notes' column without one", () => {
    spectator = create(data, 'label="Estoque por dia"');
    expect(spectator.query("caption")).toHaveText("Estoque por dia");
    expect(cells("thead th")).toEqual(["chart.category", "Feito", "Estoque"]);
  });

  describe("printed", () => {
    const paper = () =>
      new DOMParser()
        .parseFromString(
          drawnPrintDocument(
            spectator.hostElement,
            { title: "T", subtitle: "S", printedOn: "P" },
            { omitted: ".picker" },
          ),
          "text/html",
        )
        .querySelector("app-chart")!;

    it("Should be in the light colours, as wide as the sheet, its series named", () => {
      // Arrange
      colorScheme.set("dark");
      spectator = create({
        ...data,
        series: [
          { ...data.series[0], label: "A <b>" },
          ...data.series.slice(1),
        ],
      });
      // Act
      const printed = paper();
      // Assert
      expect(printed.querySelector("svg")!.getAttribute("viewBox")).toBe(
        "0 0 960 320",
      );
      expect(printed.innerHTML).toContain(chartPalette.light[0]);
      expect(printed.innerHTML).not.toContain(chartPalette.dark[0]);
      const names = printed.querySelectorAll(".chart-legend > span");
      expect(Array.from(names, (name) => name.textContent)).toEqual([
        "A <b>",
        "Estoque",
      ]);
      expect(names[0].innerHTML).toContain(
        `3px solid ${chartPalette.light[0]}`,
      );
      expect(names[1].innerHTML).toContain(
        `3px dashed ${chartPalette.light[1]}`,
      );
      // The screen keeps its own
      expect(drawn()[0].color).toBe(chartPalette.dark[0]);
    });

    it("Should name no series of a chart with one", () => {
      spectator = create({ ...data, series: data.series.slice(0, 1) });
      expect(paper().querySelector("svg")).not.toBeNull();
      expect(paper().querySelector(".chart-legend")).toBeNull();
    });

    it("Should be nothing with every series hidden", () => {
      spectator = create({
        ...data,
        series: data.series.map((s) => ({ ...s, defaultOn: false })),
      });
      expect(paper().innerHTML).toBe("");
    });
  });

  it("Should draw again in the other scheme, in its colours", () => {
    // Arrange
    spectator = create();
    const light = chart();
    const before = drawn()[0].color;
    // Act
    colorScheme.set("dark");
    spectator.detectChanges();
    // Assert
    expect(chart()).not.toBe(light);
    expect(light?.isDisposed()).toBe(true);
    expect(drawnSeries()).toEqual(["made", "stock"]);
    expect(drawn()[0].color).not.toBe(before);
  });

  it("Should draw once its element has a size, then follow it while it has one", () => {
    // Arrange
    charts.resize({ width: 0, height: 320 });
    spectator = create();
    expect(chart()).toBeUndefined();
    // Act
    charts.resize({ width: 300, height: 200 });
    spectator.detectChanges();
    // Assert
    expect(drawnSeries()).toEqual(["made", "stock"]);
    expect(chart()?.getWidth()).toBe(300);
    // Act
    charts.resize({ width: 500, height: 200 });
    expect(chart()?.getWidth()).toBe(500);
    charts.resize({ width: 400, height: 0 });
    // Assert
    expect(chart()?.getWidth()).toBe(500);
  });
});

describe("ChartComponent in an app of its own colours", () => {
  chartTesting();
  beforeAll(() => loadCharts());
  const createHost = createHostFactory({
    component: ChartComponent,
    providers: [
      provideTranslateService(),
      {
        provide: CHART_PALETTE,
        useValue: { light: ["#010203"], dark: ["#010203"] },
      },
    ],
  });

  it("Should draw in them, with no login to remember for", () => {
    const spectator = createHost(`<app-chart [data]="data" chartId="own" />`, {
      hostProps: { data },
    });
    const option = getInstanceByDom(
      spectator.get<HTMLDivElement>(".canvas"),
    )!.getOption() as unknown as DrawnOption;
    expect(option.series.map(({ color }) => color)).toEqual([
      "#010203",
      "#010203",
    ]);
  });
});

describe("ChartComponent while ECharts doesn't load", () => {
  chartTesting();
  const chunk = vi.fn();
  const createHost = createHostFactory({
    component: ChartComponent,
    providers: [
      provideTranslateService(),
      { provide: CHART_ENGINE, useFactory: () => engineLoader(chunk) },
    ],
  });

  it("Should show its figures to everyone", async () => {
    // Arrange
    const error = vi.spyOn(Logger.prototype, "error").mockReturnValue();
    chunk.mockRejectedValueOnce(new Error("offline"));
    // Act
    const spectator = createHost(`<app-chart [data]="data" chartId="a" />`, {
      hostProps: { data },
    });
    await spectator.fixture.whenStable();
    spectator.detectChanges();
    // Assert
    expect(error).toHaveBeenCalledOnce();
    expect(spectator.query(".figures")).not.toHaveClass("unseen");
    expect(spectator.get<HTMLElement>(".canvas").hidden).toBe(true);
  });
});

describe("ChartComponent without its texts", () => {
  const { chart: _, ...texts } = specTexts;
  const createHost = createHostFactory({
    component: ChartComponent,
    providers: [provideTranslateService(), provideKitTexts(texts)],
  });

  it("Should say what the app must give", () => {
    expect(() =>
      createHost(`<app-chart [data]="data" chartId="a" />`, {
        hostProps: { data },
      }),
    ).toThrow("provideKitTexts needs chart's texts");
  });
});
