import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from "@angular/core";
import { MatCheckbox } from "@angular/material/checkbox";
import {
  BrowserLogin,
  Logger,
  readPreferenceText,
  ThemeService,
  writePreference,
} from "@elvis8899/kit-angular";
import {
  injectCurrentLocale,
  injectKitTexts,
} from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";
import type { ECharts } from "echarts/core";
import {
  CHART_PALETTE,
  seriesColor,
  shownSeries,
  type ChartData,
  type ChartKind,
  type ChartSeries,
} from "./chartData";
import { buildChartOption } from "./chartOption";
import { chartTable } from "./chartTable";
import { CHART_ENGINE } from "./loadCharts";

type SeriesChoices = Record<string, boolean>;

const log = new Logger("ChartComponent");

const readChoices = (key: string): SeriesChoices => {
  try {
    const stored: unknown = JSON.parse(readPreferenceText(key) || "{}");
    return stored && typeof stored === "object"
      ? (stored as SeriesChoices)
      : {};
  } catch {
    return {};
  }
};

const injectChartTexts = () => {
  const { chart } = injectKitTexts();
  if (!chart) throw new Error("app-chart needs KitTexts' chart texts");
  return chart;
};

/**
 * A chart over categories (days, weeks, months), drawn by ECharts, which
 * loads with the first one shown. Above it, a box per series to show or
 * hide it, remembered per chart and, with a `BrowserLogin`, per account;
 * the tooltip shows each value with its unit, and the notes are marked ✎.
 * It follows the scheme, the language and its container's size, and its
 * figures are also a table only a screen reader reads, named `label`.
 *
 *   <app-chart [data]="history()" [label]="title" chartId="stock" kind="bar" />
 */
@Component({
  selector: "app-chart",
  templateUrl: "./chart.component.html",
  styleUrl: "./chart.component.scss",
  imports: [MatCheckbox, TranslatePipe],
})
export class ChartComponent {
  private readonly _theme = inject(ThemeService);
  private readonly _palette = inject(CHART_PALETTE);
  private readonly _engine = inject(CHART_ENGINE);
  private readonly _login = inject(BrowserLogin, { optional: true });

  /** Names the chart for the series choice remembered. */
  readonly chartId = input.required<string>();
  readonly data = input.required<ChartData>();
  readonly kind = input<ChartKind>("line");
  /** What it shows, already translated, as a screen reader says it: its
   * series' names unless given. */
  readonly label = input<string>();
  /** The unit of the left axis. */
  readonly yAxisName = input<string>();
  /** Its height in pixels, without the series' boxes. */
  readonly height = input(320);

  protected readonly texts = injectChartTexts();
  private readonly _locale = injectCurrentLocale();
  // The compiler maps a function of its own to the "canvas" locator, which
  // never runs
  /* v8 ignore start */
  private readonly _canvas =
    viewChild.required<ElementRef<HTMLDivElement>>("canvas");
  /* v8 ignore stop */
  private readonly _chart = signal<ECharts | null>(null);
  private readonly _failed = signal(false);
  /** It can't be drawn: its figures are shown instead, until ECharts loads
   * for a later chart. */
  protected readonly undrawn = computed(
    () => this._failed() && !this._engine.engine(),
  );

  private readonly _choicesKey = computed(() =>
    ["chartSeries", this._login?.accountId(), this.chartId()]
      .filter(Boolean)
      .join(":"),
  );
  private readonly _choices = linkedSignal(() =>
    readChoices(this._choicesKey()),
  );
  private readonly _colors = computed(
    () => this._palette[this._theme.colorScheme()],
  );

  protected readonly shown = computed(() =>
    shownSeries(this.data(), this._choices()),
  );
  protected readonly name = computed(
    () =>
      this.label() ??
      this.shown()
        .map(({ label }) => label)
        .join(", "),
  );
  protected readonly table = computed(() =>
    chartTable(this.data(), this.shown(), this._locale()),
  );

  /** The picker's rows: the series without a group, then each group; none
   * for a single series. */
  protected readonly groups = computed(() => {
    const { series: all } = this.data();
    if (all.length < 2) return null;
    const groups = new Map<string | null, ChartSeries[]>([[null, []]]);
    for (const series of all) {
      const group = series.group ?? null;
      groups.set(group, [...(groups.get(group) ?? []), series]);
    }
    return [...groups]
      .filter(([, series]) => series.length)
      .map(([heading, series]) => ({ heading, series }));
  });

  constructor() {
    this._engine.load().catch((error: unknown) => {
      log.error("ECharts didn't load", error);
      this._failed.set(true);
    });
    // A new chart for each scheme: ECharts sets its theme only on init. Made
    // once its element has a size, and resized only while it has one: an
    // element still being laid out, hidden or leaving the page measures 0,
    // and ECharts can't draw there ("Can't get DOM width or height")
    effect((onCleanup) => {
      const engine = this._engine.engine();
      if (!engine) return;
      const element = this._canvas().nativeElement;
      const theme = this._theme.colorScheme() === "dark" ? "dark" : undefined;
      let chart: ECharts | null = null;
      const fit = () => {
        if (!element.clientWidth || !element.clientHeight) return;
        if (chart) chart.resize();
        else {
          chart = engine.init(element, theme, { renderer: "svg" });
          this._chart.set(chart);
        }
      };
      const resize = new ResizeObserver(fit);
      resize.observe(element);
      fit();
      onCleanup(() => {
        resize.disconnect();
        chart?.dispose();
        this._chart.set(null);
      });
    });
    effect(() => {
      this._chart()?.setOption(
        buildChartOption({
          data: this.data(),
          kind: this.kind(),
          shown: this.shown(),
          colors: this._colors(),
          locale: this._locale(),
          yAxisName: this.yAxisName(),
        }),
        { notMerge: true },
      );
    });
  }

  protected color(series: ChartSeries): string {
    return seriesColor(this.data().series, series.key, this._colors());
  }

  protected toggle(series: ChartSeries, on: boolean) {
    const choices = { ...this._choices(), [series.key]: on };
    this._choices.set(choices);
    writePreference(this._choicesKey(), JSON.stringify(choices));
  }
}
