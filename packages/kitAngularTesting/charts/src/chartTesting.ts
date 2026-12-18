import { loadCharts } from "@elvis8899/kit-angular/charts";
import { afterEach, beforeAll, beforeEach, vi } from "vitest";

/** A chart's size in the specs, in pixels. */
export interface ChartSize {
  width: number;
  height: number;
}

// Where the DOM defines an element's size: Element in jsdom, HTMLElement in
// happy-dom
const ownerOf = (property: "clientWidth" | "clientHeight"): HTMLElement => {
  let owner: object = HTMLDivElement.prototype;
  while (!Object.hasOwn(owner, property)) owner = Object.getPrototypeOf(owner);
  return owner as HTMLElement;
};

/**
 * Draws `app-chart` in a describe's specs at once, as it would be with
 * ECharts already loaded, its element laid out (the test DOM gives every
 * element no size, and without one a chart waits). Call it in the describe;
 * `resize` lays the charts out anew and tells them, as their container
 * changing does. Every other element keeps its size.
 */
export const chartTesting = (
  initial: ChartSize = { width: 600, height: 320 },
): { resize: (size: ChartSize) => void } => {
  let size = initial;
  const observers = new Set<() => void>();
  let restore: (() => void)[] = [];

  beforeAll(() => loadCharts());

  beforeEach(() => {
    size = initial;
    observers.clear();
    const sized = (
      property: "clientWidth" | "clientHeight",
      side: keyof ChartSize,
    ) =>
      vi.spyOn(ownerOf(property), property, "get").mockImplementation(function (
        this: Element,
      ) {
        return this.matches("app-chart .canvas") ? size[side] : 0;
      });
    const spies = [
      sized("clientWidth", "width"),
      sized("clientHeight", "height"),
    ];
    const { ResizeObserver: browsers } = globalThis;
    globalThis.ResizeObserver = class {
      private readonly _tell: () => void;
      constructor(callback: ResizeObserverCallback) {
        this._tell = () => {
          callback([], this);
        };
      }
      observe() {
        observers.add(this._tell);
      }
      unobserve() {
        this.disconnect();
      }
      disconnect() {
        observers.delete(this._tell);
      }
    };
    restore = [
      ...spies.map((spy) => () => {
        spy.mockRestore();
      }),
      () => {
        globalThis.ResizeObserver = browsers;
      },
    ];
  });

  afterEach(() => {
    restore.forEach((undo) => {
      undo();
    });
  });

  return {
    resize: (to) => {
      size = to;
      observers.forEach((tell) => {
        tell();
      });
    },
  };
};
