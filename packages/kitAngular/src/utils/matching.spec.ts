import { matching } from "./matching";

describe("matching", () => {
  it("Should suggest the values containing what was typed, but not itself", () => {
    const values = ["Ajudante", "Operador", "Operador de serra", "Pião"];
    expect(matching(values, "")).toEqual(values);
    expect(matching(values, "OPERA")).toEqual([
      "Operador",
      "Operador de serra",
    ]);
    expect(matching(values, "operador")).toEqual(["Operador de serra"]);
    expect(matching(values, "pia")).toEqual(["Pião"]);
  });
});
