import { strFromU8, unzipSync } from "fflate";

/** A cell that has a value: its column (1 is A), its text, and its value, a
 * number for a numeric cell. */
export interface ReadCell {
  col: number;
  text: string;
  value: string | number;
}

/** A row's cells that have a value, left to right. */
export interface ReadRow {
  cells: ReadCell[];
}

export interface ReadSheet {
  name: string;
  /** Those with a value in some cell. */
  rows: ReadRow[];
}

/** The file isn't an Excel one (.xlsx, .xlsm): another type under its name,
 * the old .xls, one cut short. */
export class NotXlsxError extends Error {
  override readonly name = "NotXlsxError";
  constructor() {
    super("Not an .xlsx file");
  }
}

const decode = (text: string): string =>
  text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/_x([0-9a-fA-F]{4})_/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );

const attribute = (tag: string, name: string): string =>
  decode(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "");

// The text of a shared or inline string: every <t>, without the phonetic
// runs (<rPh>)
const runsText = (xml: string): string =>
  Array.from(
    xml
      .replace(/<rPh\b[\s\S]*?<\/rPh>/g, "")
      .matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g),
    (match) => decode(match[1]),
  ).join("");

const columnNumber = (letters: string): number =>
  letters
    .split("")
    .reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);

// Excel's errors as a formula's text holds them, in English and Portuguese
const errorTexts = ["#n/d", "#n/a", "#value!", "#valor!", "#ref!"];

/** A cell's value by its type: a shared string, an inline one, a formula's
 * text, a boolean, or a number; an error or no value is blank. */
const cellValue = (
  type: string,
  raw: string | undefined,
  body: string,
  shared: readonly string[],
): string | number => {
  if (type === "s") return shared[Number(raw)] ?? "";
  if (type === "inlineStr") return runsText(body);
  if (type === "e" || raw === undefined) return "";
  return type === "str" || type === "b" ? decode(raw) : Number(raw);
};

const cellOf = (
  attrs: string,
  body: string,
  shared: readonly string[],
): ReadCell[] => {
  const ref = /\sr="([A-Z]+)\d+"/.exec(attrs)?.[1];
  if (!ref) return [];
  const type = /\st="([^"]*)"/.exec(attrs)?.[1] ?? "";
  // <v xml:space="preserve"> on a formula's text that ends in a space
  const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1];
  const value = cellValue(type, raw, body, shared);
  const text = String(value).trim();
  if (!text || errorTexts.includes(text.toLowerCase())) return [];
  return [
    {
      col: columnNumber(ref),
      text,
      value: typeof value === "number" ? value : text,
    },
  ];
};

const sheetRows = (xml: string, shared: readonly string[]): ReadRow[] =>
  Array.from(xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g), (row) =>
    Array.from(
      (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g),
      (cell) => cellOf(cell[1], cell[2] ?? "", shared),
    ).flat(),
  ).flatMap((cells) => (cells.length ? [{ cells }] : []));

// The zip's files as text, by path: blank for one it hasn't
const unzippedText = (bytes: Uint8Array) => {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new NotXlsxError();
  }
  return (name: string) => (files[name] ? strFromU8(files[name]) : "");
};

// A sheet's file in the zip, from the workbook's relationship target:
// absolute, or relative to xl/
const sheetPath = (target: string) =>
  target.startsWith("/")
    ? target.slice(1)
    : `xl/${target.replace(/^\.\//, "")}`;

/**
 * An Excel file's sheets (.xlsx, .xlsm), in the workbook's order, with each
 * cell's exact value: a date is its serial number, as Excel keeps it, and
 * an error (#N/A) is blank. Throws `NotXlsxError` for another file.
 */
export const readXlsx = (bytes: Uint8Array): ReadSheet[] => {
  const text = unzippedText(bytes);
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw new NotXlsxError();
  const targets = new Map(
    Array.from(
      text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g),
      ([tag]) => [attribute(tag, "Id"), attribute(tag, "Target")] as const,
    ),
  );
  const shared = Array.from(
    text("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g),
    (match) => runsText(match[1]),
  );
  return Array.from(workbook.matchAll(/<sheet\b[^>]*>/g), ([tag]) => ({
    name: attribute(tag, "name"),
    rows: sheetRows(
      text(sheetPath(targets.get(attribute(tag, "r:id")) ?? "")),
      shared,
    ),
  }));
};

/** A row's texts by column, "" where it has none: `textsOf(row)[0]` is A's. */
export const textsOf = ({ cells }: ReadRow): string[] => {
  const texts: string[] = [];
  for (const { col, text } of cells) texts[col - 1] = text;
  return Array.from(texts, (text) => text ?? "");
};
