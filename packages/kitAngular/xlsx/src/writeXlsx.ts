import { strToU8, zipSync } from "fflate";

// An Excel file (.xlsx): a zip of the few XML parts Excel, LibreOffice and
// Google Sheets need. Text is written inline and numbers as numbers, so a
// column can be summed there; the first row is bold

/** A cell: text, a number, or nothing. */
export type XlsxCell = string | number | null;

/** A sheet, its first row its headers. */
export interface XlsxSheet {
  /** Cut to the 31 characters Excel allows, what it refuses as spaces, and
   * numbered when another sheet has it. */
  name: string;
  rows: readonly (readonly XlsxCell[])[];
  /** The decimals each column's numbers show, by its place; none shows them
   * as Excel does by itself (1234,5). Excel writes the separators in the
   * reader's language: 1.234,50. */
  decimals?: readonly (number | undefined)[];
}

const maxCellText = 32_767;
const maxSheetName = 31;

const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const mainNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const packageNs = "http://schemas.openxmlformats.org/package/2006";
const officeNs =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const partType = "application/vnd.openxmlformats-officedocument.spreadsheetml";

// What XML has no way to write: control characters but tab and line
// breaks, half a surrogate pair, and the two codes that are no character
const notXml =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

const escapeXml = (text: string): string =>
  text
    .replace(notXml, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Excel reads _x0041_ as the character of that code, so text that happens
// to say it has its first underscore written so
const cellText = (text: string): string =>
  escapeXml(
    text.slice(0, maxCellText).replace(/_(?=x[0-9a-fA-F]{4}_)/g, "_x005F_"),
  );

const columnName = (index: number): string => {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

// What Excel takes for a formula when it's typed. Written inline it's text,
// but editing the cell, or saving the sheet as CSV and opening that, would
// run it
const looksLikeFormula = /^[=+\-@＝＋－＠\t\r\n]/;

/** The cells' styles, each kept once: their place is the cell's `s`. */
const cellStyles = () => {
  const styles = [""];
  const formats: number[] = [];
  const idOf = (xml: string) => {
    if (!styles.includes(xml)) styles.push(xml);
    return styles.indexOf(xml);
  };
  return {
    text: (bold: boolean, formula: boolean) =>
      idOf(
        (bold ? ' fontId="1" applyFont="1"' : "") +
          // Excel's own mark of a text typed after an apostrophe
          (formula ? ' quotePrefix="1"' : ""),
      ),
    number: (bold: boolean, decimals: number | undefined) => {
      if (decimals !== undefined && !formats.includes(decimals))
        formats.push(decimals);
      return idOf(
        (bold ? ' fontId="1" applyFont="1"' : "") +
          (decimals === undefined
            ? ""
            : ` numFmtId="${164 + decimals}" applyNumberFormat="1"`),
      );
    },
    xml: () =>
      `${header}<styleSheet xmlns="${mainNs}">${
        formats.length
          ? `<numFmts count="${formats.length}">${formats
              .map(
                (decimals) =>
                  `<numFmt numFmtId="${164 + decimals}" formatCode="#,##0${decimals ? `.${"0".repeat(decimals)}` : ""}"/>`,
              )
              .join("")}</numFmts>`
          : ""
      }<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${styles.length}">${styles
        .map((xml) => `<xf xfId="0"${xml}/>`)
        .join("")}</cellXfs></styleSheet>`,
  };
};

type CellStyles = ReturnType<typeof cellStyles>;

const sheetXml = (
  { rows, decimals = [] }: XlsxSheet,
  styles: CellStyles,
): string => {
  const cellXml = (value: XlsxCell, row: number, column: number): string => {
    if (value === null || value === "") return "";
    const at = (style: number) =>
      `r="${columnName(column)}${row + 1}"${style ? ` s="${style}"` : ""}`;
    const bold = row === 0;
    if (typeof value === "number")
      return Number.isFinite(value)
        ? `<c ${at(styles.number(bold, decimals[column]))}><v>${value}</v></c>`
        : "";
    const style = styles.text(bold, looksLikeFormula.test(value));
    return `<c ${at(style)} t="inlineStr"><is><t xml:space="preserve">${cellText(value)}</t></is></c>`;
  };
  return `${header}<worksheet xmlns="${mainNs}"><sheetData>${rows
    .map(
      (cells, row) =>
        `<row r="${row + 1}">${cells
          .map((value, column) => cellXml(value, row, column))
          .join("")}</row>`,
    )
    .join("")}</sheetData></worksheet>`;
};

// Excel refuses the file over a name with : \ / ? * [ ], an apostrophe at
// either end, or two that differ only by case
const sheetNames = (sheets: readonly XlsxSheet[]): string[] => {
  const taken = new Set<string>();
  return sheets.map(({ name }, index) => {
    const clean =
      name
        .replace(/[:\\/?*[\]]/g, " ")
        .slice(0, maxSheetName)
        .replace(/^'|'$/g, " ")
        .trim() || String(index + 1);
    let free = clean;
    for (let n = 2; taken.has(free.toLowerCase()); n++) {
      const number = ` (${n})`;
      free = clean.slice(0, maxSheetName - number.length) + number;
    }
    taken.add(free.toLowerCase());
    return free;
  });
};

/** An Excel file's bytes: the sheets given, in order. */
export const writeXlsx = (sheets: readonly XlsxSheet[]): Uint8Array => {
  const styles = cellStyles();
  const parts = sheets.map((sheet) => sheetXml(sheet, styles));
  const relationship = (id: number, type: string, target: string) =>
    `<Relationship Id="rId${id}" Type="${officeNs}/${type}" Target="${target}"/>`;
  const override = (part: string, type: string) =>
    `<Override PartName="/xl/${part}.xml" ContentType="${partType}.${type}+xml"/>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": `${header}<Types xmlns="${packageNs}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${override("workbook", "sheet.main")}${override("styles", "styles")}${parts
      .map((_, i) => override(`worksheets/sheet${i + 1}`, "worksheet"))
      .join("")}</Types>`,
    "_rels/.rels": `${header}<Relationships xmlns="${packageNs}/relationships">${relationship(1, "officeDocument", "xl/workbook.xml")}</Relationships>`,
    "xl/workbook.xml": `${header}<workbook xmlns="${mainNs}" xmlns:r="${officeNs}"><sheets>${sheetNames(
      sheets,
    )
      .map(
        (name, i) =>
          `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${header}<Relationships xmlns="${packageNs}/relationships">${parts
      .map((_, i) =>
        relationship(i + 1, "worksheet", `worksheets/sheet${i + 1}.xml`),
      )
      .join(
        "",
      )}${relationship(parts.length + 1, "styles", "styles.xml")}</Relationships>`,
    "xl/styles.xml": styles.xml(),
  };
  parts.forEach((xml, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = xml;
  });
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, xml]) => [name, strToU8(xml)]),
    ),
  );
};
