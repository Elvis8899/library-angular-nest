import { describe, expect, it } from "vitest";
import { csvDay, csvFile, type CsvCell } from "./csv.js";

describe("csvFile", () => {
  const cell = (value: CsvCell) =>
    csvFile([[value]])
      .slice(1)
      .replace(/\r\n$/, "");

  it("Should write the rows as Excel in Portuguese opens them", () => {
    expect(csvFile([["Data", "Valor"], [], [csvDay("2026-11-13"), 12.5]])).toBe(
      "\uFEFFData;Valor\r\n\r\n13/11/2026;12,5\r\n",
    );
  });

  it.each<[string, CsvCell, string]>([
    ["nothing", null, ""],
    ["a number", -3, "-3"],
    ["an amount", { value: -1710, decimals: 2 }, "-1710,00"],
    ["an amount from cents", { value: 29 / 100, decimals: 2 }, "0,29"],
    ["a semicolon", "a;b", '"a;b"'],
    ["quotes", 'a "b"', '"a ""b"""'],
    ["a line break", "a\nb", '"a\nb"'],
  ])("Should write %s", (_, value, written) => {
    expect(cell(value)).toBe(written);
  });

  it.each([
    ['=HYPERLINK("http://x";"y")', `"'=HYPERLINK(""http://x"";""y"")"`],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["+A1", "'+A1"],
    ["-2+cmd|' /C calc'!A0", "'-2+cmd|' /C calc'!A0"],
    ["\t=1", "'\t=1"],
    ["\n=1", `"'\n=1"`],
    ["＝1+1", "'＝1+1"],
    ["＋A1", "'＋A1"],
    ["－1+1", "'－1+1"],
    ["＠SUM(A1)", "'＠SUM(A1)"],
    ["+55 11 3333-4444, =1", "'+55 11 3333-4444, =1"],
  ])("Should keep %s from running", (typed, written) => {
    expect(cell(typed)).toBe(written);
  });

  it.each([
    "+55 (11) 91234-5678",
    "+55 11 99999-9999, +55 11 3333-4444",
    "+55 11 9999 / 3333",
    "-12,5",
    "a=b",
    "",
  ])("Should leave %s as it was typed", (typed) => {
    expect(cell(typed)).toBe(typed);
  });
});
