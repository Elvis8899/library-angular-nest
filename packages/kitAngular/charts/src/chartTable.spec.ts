import type { ChartData } from "./chartData";
import { chartTable } from "./chartTable";

describe("chartTable", () => {
  const data: ChartData = {
    categories: ["01/11", "02/11"],
    series: [
      { key: "a", label: "A", values: [1000.5, null], stack: "p" },
      { key: "b", label: "B", values: [2], format: (v) => `${v} un` },
    ],
  };

  it("Should write each value as the chart's tooltip does", () => {
    expect(chartTable(data, data.series, "pt-BR")).toEqual({
      headings: ["A", "B"],
      rows: [
        { category: "01/11", values: ["1.000,5", "2 un"], note: "" },
        { category: "02/11", values: ["—", "—"], note: "" },
      ],
      noted: false,
    });
  });

  it("Should add the stacks' total and the notes", () => {
    expect(
      chartTable(
        { ...data, stackTotal: { label: "Total" }, notes: ["", "Faltou luz"] },
        [data.series[0]],
        "pt-BR",
      ),
    ).toEqual({
      headings: ["A", "Total"],
      rows: [
        { category: "01/11", values: ["1.000,5", "1.000,5"], note: "" },
        { category: "02/11", values: ["—", "0"], note: "Faltou luz" },
      ],
      noted: true,
    });
  });
});
