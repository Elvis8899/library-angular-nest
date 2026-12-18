import { matchesWords, matching } from "./matching";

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

describe("matchesWords", () => {
  it("Should find the texts holding every word typed, or any when blank", () => {
    expect(matchesWords("jose  SILVA", "José da Silva")).toBe(true);
    expect(matchesWords("silva 12", "José da Silva", null, 12)).toBe(true);
    expect(matchesWords("jose lima", "José da Silva")).toBe(false);
    expect(matchesWords(" ", "José da Silva", undefined)).toBe(true);
  });
});
