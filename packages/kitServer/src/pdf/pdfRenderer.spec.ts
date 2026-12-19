import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { E } from "../application/monads.js";
import { PdfRenderer } from "./index.js";

const pixel =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("PdfRenderer", () => {
  const { render } = new PdfRenderer();

  it("Should render a document, its fonts and a logo given as data", async () => {
    const pdf = await render({
      content: [
        { text: "Recibo nº 12: ação", bold: true, italics: true },
        { image: `data:image/png;base64,${pixel}`, width: 10 },
      ],
    })();

    expect(E.isRight(pdf) && pdf.right.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("Should read no file or address a document names", async () => {
    const folder = mkdtempSync(join(tmpdir(), "pdf-"));
    const file = join(folder, "pixel.png");
    writeFileSync(file, Buffer.from(pixel, "base64"));

    const fonts = join(
      dirname(createRequire(import.meta.url).resolve("pdfmake/package.json")),
      "fonts",
      "Roboto",
    );
    const around = `${fonts}/${relative(fonts, file)}`;

    const local = await render({ content: [{ image: file }] })();
    const through = await render({ content: [{ image: around }] })();
    const missing = await render({ content: [{ image: `${file}x` }] })();
    const remote = await render({
      content: [{ image: "logo" }],
      images: { logo: "http://127.0.0.1:1/logo.png" },
    })();
    rmSync(folder, { recursive: true });

    expect(E.isLeft(local) && local.left.message).toMatch(/access|denied/i);
    expect(E.isLeft(through) && through.left.message).toMatch(/access|denied/i);
    expect(E.isLeft(missing)).toBe(true);
    expect(E.isLeft(remote) && remote.left.message).toMatch(/access|denied/i);
  });
});
