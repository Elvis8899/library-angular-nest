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
import { escapeHtml, printAs } from "@elvis8899/kit-angular/files";
import {
  injectCurrentLocale,
  injectTextsOf,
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
import { CHART_ENGINE, type ChartEngine } from "./loadCharts";

// A landscape A4's width, or near it
const paperWidth = 960;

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

/**
 * A chart over categories (days, weeks, months), drawn by ECharts, which
 * loads with the first one shown. Above it, a box per series to show or
 * hide it, remembered per chart and, with a `BrowserLogin`, per account;
 * the tooltip shows each value with its unit, and the notes are marked ✎.
 * It follows the scheme, the language and its container's size, and its
 * figures are also a table only a screen reader reads, named `label`.
 * Printed (`drawnPrintDocument`), it's drawn anew in the light colours, as
 * wide as the sheet, the series shown named in place of the boxes.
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

  protected readonly texts = injectTextsOf("chart");
  private readonly _locale = injectCurrentLocale();
  // The compiler maps a function of its own to the "canvas" locator, which
  // never runs
  /* v8 ignore start */
  private readonly _canvas =
    viewChild.required<ElementRef<HTMLDivElement>>("canvas");
  /* v8 ignore stop */
  private readonly _chart = signal<ECharts | null>(null);
  /** It can't be drawn: its figures are shown instead. */
  protected readonly undrawn = signal(false);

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
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    this._engine.load().catch((error: unknown) => {
      log.error("ECharts didn't load", error);
      this.undrawn.set(true);
    });
    // A new chart for each scheme: ECharts sets its theme only on init. Made
    // once its element has a size, and resized only while it has one: an
    // element still being laid out, hidden or leaving the page measures 0,
    // and ECharts can't draw there ("Can't get DOM width or height")
    effect((onCleanup) => {
      const engine = this._engine.engine();
      if (!engine) return;
      const element = this._canvas().nativeElement;
      printAs(host, () => this._onPaper(engine, element.clientWidth));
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
      this._chart()?.setOption(this._option(this._colors()), {
        notMerge: true,
      });
    });
  }

  private _option(colors: readonly string[]) {
    return buildChartOption({
      data: this.data(),
      kind: this.kind(),
      shown: this.shown(),
      colors,
      locale: this._locale(),
      yAxisName: this.yAxisName(),
    });
  }

  private _onPaper(engine: ChartEngine, screenWidth: number): string {
    if (!this.shown().length) return "";
    const colors = this._palette.light;
    const chart = engine.init(null, undefined, {
      renderer: "svg",
      ssr: true,
      width: Math.max(screenWidth, paperWidth),
      height: this.height(),
    });
    chart.setOption(this._option(colors));
    const svg = chart.renderToSVGString();
    chart.dispose();
    return this._legend(colors) + svg;
  }

  // The boxes are for a screen; a single series has none there either
  private _legend(colors: readonly string[]): string {
    const { series: all } = this.data();
    if (all.length < 2) return "";
    const names = this.shown().map(
      ({ key, label, dashed }) =>
        `<span><span style="display:inline-block;width:14px;margin-right:4px;vertical-align:middle;border-top:3px ${
          dashed ? "dashed" : "solid"
        } ${escapeHtml(seriesColor(all, key, colors))}"></span>${escapeHtml(label)}</span>`,
    );
    return `<p class="chart-legend" style="display:flex;flex-wrap:wrap;gap:4px 16px;margin:0 0 8px;font:var(--mat-sys-body-small)">${names.join("")}</p>`;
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
