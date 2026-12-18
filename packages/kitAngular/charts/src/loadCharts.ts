import { InjectionToken, signal, type Signal } from "@angular/core";

/** ECharts, with what the charts draw. */
type ChartEngine = typeof import("./chartEngine");

/** A library that loads once, however many ask for it. */
interface EngineLoader {
  /** Once loaded; null until then. */
  engine: Signal<ChartEngine | null>;
  /** Rejected when it can't load, and tried again by the next call. */
  load: () => Promise<void>;
}

export const engineLoader = (
  chunk: () => Promise<ChartEngine>,
): EngineLoader => {
  const engine = signal<ChartEngine | null>(null);
  let loading: Promise<void> | undefined;
  return {
    engine: engine.asReadonly(),
    load: () =>
      (loading ??= chunk().then(
        (loaded) => {
          engine.set(loaded);
        },
        (error: unknown) => {
          loading = undefined;
          throw error;
        },
      )),
  };
};

// One for the page, not per injector: a module loads once
const echarts = engineLoader(() => import("./chartEngine"));

/** What the charts load ECharts with; the kit's specs fail it. */
export const CHART_ENGINE = new InjectionToken<EngineLoader>("CHART_ENGINE", {
  providedIn: "root",
  factory: () => echarts,
});

/**
 * Loads ECharts, a chunk of its own (some 500 kB) that the first chart
 * shown asks for by itself: called before, the chart is drawn at once. One
 * that fails (no connection, a new deploy) is asked for again by the next
 * call.
 */
export const loadCharts = (): Promise<void> => echarts.load();
