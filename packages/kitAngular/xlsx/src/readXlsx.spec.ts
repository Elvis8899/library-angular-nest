import { strToU8, zipSync } from "fflate";
import { NotXlsxError, readXlsx, textsOf } from "./readXlsx";

// An .xlsx written by hand, as Excel writes one
const zipOf = (files: Record<string, string>): Uint8Array =>
  zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
    ),
  );

describe("readXlsx", () => {
  it("Should read every kind of cell Excel writes", () => {
    const sheet = `<worksheet><sheetData>
      <row r="1"/>
      <row r="2">
        <c r="A2" t="s"><v>0</v></c>
        <c r="B2" t="inlineStr"><is><t>In</t><t xml:space="preserve">line</t></is></c>
        <c r="C2" t="str"><v>F&amp;rmula &amp;lt;</v></c>
        <c r="D2" t="b"><v>1</v></c>
        <c r="E2" t="e"><v>#N/A</v></c>
        <c r="F2"/>
        <c t="s"><v>0</v></c>
        <c r="G2" t="s"><v>9</v></c>
        <c r="H2" t="str"><v>#N/D</v></c>
        <c r="I2" t="str"><f>A2</f><v xml:space="preserve">Guardanapos </v></c>
        <c r="AA2"><v>1.5</v></c>
      </row>
    </sheetData></worksheet>`;
    const [only] = readXlsx(
      zipOf({
        "xl/workbook.xml": `<workbook><sheets><sheet name="A &amp; B" r:id="r1"/></sheets></workbook>`,
        "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="r1" Target="/xl/worksheets/a.xml"/></Relationships>`,
        "xl/sharedStrings.xml": `<sst><si><r><t>Tex</t></r><r><t>to_x000D_&#x41;&#66;&lt;&gt;&quot;&apos;</t></r><rPh><t>ignored</t></rPh></si></sst>`,
        "xl/worksheets/a.xml": sheet,
      }),
    );
    expect(only.name).toBe("A & B");
    expect(only.rows).toEqual([
      {
        cells: [
          { col: 1, text: "Texto\rAB<>\"'", value: "Texto\rAB<>\"'" },
          { col: 2, text: "Inline", value: "Inline" },
          { col: 3, text: "F&rmula &lt;", value: "F&rmula &lt;" },
          { col: 4, text: "1", value: "1" },
          { col: 9, text: "Guardanapos", value: "Guardanapos" },
          { col: 27, text: "1.5", value: 1.5 },
        ],
      },
    ]);
  });

  it("Should read the sheets in the workbook's order, wherever their files are", () => {
    const row = (text: string) =>
      `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${text}</t></is></c></row></sheetData></worksheet>`;
    const sheets = readXlsx(
      zipOf({
        "xl/workbook.xml": `<workbook><sheets><sheet name="B" r:id="r2"/><sheet name="A" r:id="r1"/><sheet name="C"/></sheets></workbook>`,
        "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="r1" Target="worksheets/a.xml"/><Relationship Id="r2" Target="./worksheets/b.xml"/></Relationships>`,
        "xl/worksheets/a.xml": row("a"),
        "xl/worksheets/b.xml": row("b"),
      }),
    );
    expect(
      sheets.map(({ name, rows }) => [name, rows.flatMap(textsOf)]),
    ).toEqual([
      ["B", ["b"]],
      ["A", ["a"]],
      ["C", []],
    ]);
  });

  it("Should refuse a file that isn't an Excel file", () => {
    expect(() => readXlsx(new Uint8Array([1, 2, 3]))).toThrow(NotXlsxError);
    expect(() => readXlsx(zipOf({ "a.txt": "a" }))).toThrow(NotXlsxError);
  });
});

describe("textsOf", () => {
  it("Should keep each text in its column", () => {
    expect(
      textsOf({
        cells: [
          { col: 2, text: "b", value: "b" },
          { col: 4, text: "4", value: 4 },
        ],
      }),
    ).toEqual(["", "b", "", "4"]);
  });
});
