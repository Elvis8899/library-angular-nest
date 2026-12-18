import { BrowserLogin } from "@elvis8899/kit-angular";
import {
  createHostFactory,
  type SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { ChartComponent, type ChartData } from "@elvis8899/kit-angular/charts";
import { provideKitTexts, type KitTexts } from "@elvis8899/kit-angular/i18n";
import { provideTranslateService } from "@ngx-translate/core";
import { chartTesting } from "./chartTesting";

const data: ChartData = {
  categories: ["01/10", "02/10"],
  series: [{ key: "made", label: "Made", values: [1, 2] }],
};
const texts = {
  chart: { pickOne: "pickOne", category: "category", notes: "notes" },
};

describe("chartTesting", () => {
  const charts = chartTesting();
  let spectator: SpectatorHost<ChartComponent>;
  const createHost = createHostFactory({
    component: ChartComponent,
    providers: [
      provideTranslateService(),
      provideKitTexts(texts as unknown as KitTexts),
      { provide: BrowserLogin, useValue: null },
    ],
  });
  const drawnWidth = () =>
    spectator.query(".canvas svg")?.getAttribute("width");

  beforeEach(() => {
    spectator = createHost(`<app-chart [data]="data" chartId="a" />`, {
      hostProps: { data },
    });
  });

  it("Should draw a chart at once, at the size given", () => {
    expect(drawnWidth()).toBe("600");
    expect(spectator.element.clientWidth).toBe(0);
  });

  it("Should draw it again at another size", () => {
    charts.resize({ width: 300, height: 200 });
    expect(drawnWidth()).toBe("300");
  });

  it("Should start each test at the size given", () => {
    expect(drawnWidth()).toBe("600");
  });

  it("Should stop telling an observer that looks away", () => {
    const told = vi.fn();
    const observer = new ResizeObserver(told);
    observer.observe(document.body);
    charts.resize({ width: 1, height: 1 });
    observer.unobserve(document.body);
    charts.resize({ width: 2, height: 2 });
    expect(told).toHaveBeenCalledOnce();
  });
});
