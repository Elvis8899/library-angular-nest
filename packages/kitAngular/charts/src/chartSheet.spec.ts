import type { ChartData } from "./chartData";
import { chartSheet } from "./chartSheet";

describe("chartSheet", () => {
  const headers = { category: "Período", notes: "Observações" };
  const data: ChartData = {
    categories: ["01/11", "02/11"],
    series: [
      { key: "a", label: "Feito", values: [3] },
      { key: "b", label: "Estoque", values: [10, 12], defaultOn: false },
    ],
  };
  const rowsOf = (notes?: string[]) =>
    chartSheet("Produção", { ...data, notes }, headers).rows;

  it("Should write a row per category and a column per series, the notes last", () => {
    expect(chartSheet("Produção", data, headers).name).toBe("Produção");
    expect(rowsOf(["", "Faltou luz"])).toEqual([
      ["Período", "Feito", "Estoque", "Observações"],
      ["01/11", 3, 10, null],
      ["02/11", null, 12, "Faltou luz"],
    ]);
  });

  it("Should leave the notes' column out when no category has one", () => {
    const plain = [
      ["Período", "Feito", "Estoque"],
      ["01/11", 3, 10],
      ["02/11", null, 12],
    ];
    expect(rowsOf(["", ""])).toEqual(plain);
    expect(rowsOf()).toEqual(plain);
  });
});
