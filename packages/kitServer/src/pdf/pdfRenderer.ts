import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import pdfmake from "pdfmake";
import type { TDocumentDefinitions } from "pdfmake/interfaces.js";
import { E, TE } from "../application/monads.js";

/** A document as pdfmake takes it: its `content`, `styles`, page… */
export type PdfDocument = TDocumentDefinitions;

// The fonts pdfmake ships (Roboto, with its italics), read from its folder
const fontFolder =
  realpathSync(
    join(
      dirname(createRequire(import.meta.url).resolve("pdfmake/package.json")),
      "fonts",
      "Roboto",
    ),
  ) + sep;

// By the file it really is: through no `..` and no link
const isFont = (path: string): boolean => {
  try {
    return realpathSync(path).startsWith(fontFolder);
  } catch {
    return false;
  }
};

pdfmake.setFonts({
  Roboto: {
    normal: `${fontFolder}Roboto-Regular.ttf`,
    bold: `${fontFolder}Roboto-Medium.ttf`,
    italics: `${fontFolder}Roboto-Italic.ttf`,
    bolditalics: `${fontFolder}Roboto-MediumItalic.ttf`,
  },
});
pdfmake.setLocalAccessPolicy(isFont);
pdfmake.setUrlAccessPolicy(() => false);

/**
 * Renders a document's definition as a PDF's bytes, with pdfmake and its
 * Roboto. A document reads only its fonts from the disk and nothing from
 * the network, whatever text it was made from: an image comes in as a data
 * URL, and one named by a path or an address fails the render.
 *
 *   providers: [PdfRenderer] // in the module that makes documents
 */
export class PdfRenderer {
  render = (document: PdfDocument): TE.TaskEither<Error, Buffer> =>
    TE.tryCatch(() => pdfmake.createPdf(document).getBuffer(), E.toError);
}
