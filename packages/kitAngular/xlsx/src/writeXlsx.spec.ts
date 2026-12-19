import { strFromU8, unzipSync } from "fflate";
import { readXlsx, textsOf } from "./readXlsx";
import { writeXlsx, type XlsxSheet } from "./writeXlsx";

const partsOf = (...sheets: XlsxSheet[]) => {
  const files = unzipSync(writeXlsx(sheets));
  return (name: string) => strFromU8(files[name]);
};
const namesOf = (...names: string[]) =>
  readXlsx(writeXlsx(names.map((name) => ({ name, rows: [] })))).map(
    ({ name }) => name,
  );

describe("writeXlsx", () => {
  it("Should write text as text and numbers as numbers, and nothing for neither", () => {
    const [sheet] = readXlsx(
      writeXlsx([
        {
          name: "Contas",
          rows: [
            ["Área", "Pago"],
            ['A & "B" <c>', 10.5],
            [null, "", Number.NaN, Infinity, 0],
          ],
        },
      ]),
    );
    expect(sheet).toEqual({
      name: "Contas",
      rows: [
        {
          cells: [
            { col: 1, text: "Área", value: "Área" },
            { col: 2, text: "Pago", value: "Pago" },
          ],
        },
        {
          cells: [
            { col: 1, text: 'A & "B" <c>', value: 'A & "B" <c>' },
            { col: 2, text: "10.5", value: 10.5 },
          ],
        },
        { cells: [{ col: 5, text: "0", value: 0 }] },
      ],
    });
  });

  it("Should name the columns past Z", () => {
    const row = Array.from({ length: 703 }, (_, i) => i + 1);
    const [sheet] = readXlsx(writeXlsx([{ name: "A", rows: [row] }]));
    expect(sheet.rows[0].cells.map(({ col }) => col)).toEqual(row);
  });

  it("Should drop what XML can't hold, and keep what Excel would read as a code", () => {
    const [{ rows }] = readXlsx(
      writeXlsx([
        {
          name: "A",
          rows: [
            ["a\u0001b\uffff", "\ud83d|\ude00|\u{1f600}", "item_x0041_b"],
            ["x".repeat(40_000)],
          ],
        },
      ]),
    );
    expect(textsOf(rows[0])).toEqual(["ab", "||\u{1f600}", "item_x0041_b"]);
    expect(textsOf(rows[1])[0]).toHaveLength(32_767);
  });

  it("Should keep as text what Excel would take for a formula, even once edited", () => {
    // Arrange
    const typed = [
      "=1+1",
      "+55 11",
      "-x",
      "@SUM(A1)",
      "\tx",
      "\rx",
      "\nx",
      "＝1",
      "＋A1",
      "－x",
      "＠A1",
    ];
    // Act
    const part = partsOf({
      name: "A",
      rows: [["=H"], [...typed, "a=1", -5]],
    });
    const sheet = part("xl/worksheets/sheet1.xml");
    const styles = Array.from(
      part("xl/styles.xml")
        .split("<cellXfs")[1]
        .matchAll(/<xf [^>]*>/g),
      ([xf]) => xf,
    );
    const styleOf = (ref: string) =>
      styles[Number(new RegExp(`r="${ref}" s="(\\d+)"`).exec(sheet)?.[1] ?? 0)];
    // Assert: no formula, and each marked as typed after an apostrophe
    expect(sheet).not.toContain("<f>");
    expect(styleOf("A1")).toContain('fontId="1" applyFont="1" quotePrefix="1"');
    for (const ref of [..."ABCDEFGHIJK"].map((column) => `${column}2`))
      expect(styleOf(ref)).toContain('quotePrefix="1"');
    for (const ref of ["L2", "M2"]) expect(styleOf(ref)).toBe('<xf xfId="0"/>');
    const [read] = readXlsx(
      writeXlsx([{ name: "A", rows: [typed.slice(0, 4)] }]),
    );
    expect(textsOf(read.rows[0])).toEqual(typed.slice(0, 4));
  });

  it("Should show a column's numbers to its decimals", () => {
    const part = partsOf({
      name: "A",
      rows: [
        ["Peças", "Valor", "Total"],
        [1234, 1234.5, 7],
        [1, 2, 8],
      ],
      decimals: [0, 2],
    });
    const styles = part("xl/styles.xml");
    expect(styles).toContain(
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="#,##0.00"/></numFmts>',
    );
    expect(styles).toContain(
      '<cellXfs count="4"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="166" applyNumberFormat="1"/></cellXfs>',
    );
    expect(part("xl/worksheets/sheet1.xml")).toContain(
      '<row r="2"><c r="A2" s="2"><v>1234</v></c><c r="B2" s="3"><v>1234.5</v></c><c r="C2"><v>7</v></c></row>',
    );
  });

  it("Should show a number in the header bold, to its column's decimals", () => {
    const part = partsOf({ name: "A", rows: [[2025, 2026]], decimals: [0] });
    expect(part("xl/styles.xml")).toContain(
      '<xf xfId="0" fontId="1" applyFont="1" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" fontId="1" applyFont="1"/>',
    );
  });

  it("Should give each sheet a name Excel takes", () => {
    expect(namesOf("Por área: <total>?", "", "'x'")).toEqual([
      "Por área  <total>",
      "2",
      "x",
    ]);
    // Cut to 31 characters, and never the same twice
    const long = "Movimentação por fornecedor e mês";
    expect(namesOf(long, long, long.toUpperCase(), "a")).toEqual([
      "Movimentação por fornecedor e m",
      "Movimentação por fornecedor (2)",
      "MOVIMENTAÇÃO POR FORNECEDOR (3)",
      "a",
    ]);
  });
});
