const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text made safe inside an HTML page's text or attributes, as String()
 * writes it; "" for none. */
export const escapeHtml = (
  text: string | number | boolean | null | undefined,
): string =>
  String(text ?? "").replace(/[&<>"']/g, (char) => htmlEscapes[char]);

/**
 * Prints an HTML page through a hidden frame, once its images loaded, and
 * removes the frame after. The page is the app's: its text goes through
 * `escapeHtml`.
 */
export const printDocument = (
  html: string,
  document: Document = globalThis.document,
): void => {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.srcdoc = html;
  frame.addEventListener(
    "load",
    () => {
      const view = frame.contentWindow;
      view?.addEventListener("afterprint", () => frame.remove(), {
        once: true,
      });
      view?.focus();
      view?.print();
    },
    { once: true },
  );
  document.body.appendChild(frame);
};

/** What a printed copy of a screen says above it. */
export interface PrintHeading {
  title: string;
  /** What's printed: the section, the period… */
  subtitle: string;
  /** When, and by whom. */
  printedOn: string;
}

/** How a screen's copy is printed. */
export interface DrawnPrintOptions {
  /** A selector of what paper can't use: buttons, filters, loading bars. */
  omitted?: string;
  /** Styles of the print's own, after the app's. */
  styles?: string;
  /** The sheet, as CSS's `@page` takes it ("A4 landscape" unless given). */
  size?: string;
}

const paperDrawings = new WeakMap<Element, () => string>();

/** What an element drawn for the screen's scheme and width (a drawing of the
 * app's own) holds on paper instead: its HTML, made when it's printed, its
 * text through `escapeHtml`. `app-chart` says its own. */
export const printAs = (element: Element, draw: () => string): void => {
  paperDrawings.set(element, draw);
};

// Light on white whatever the screen's scheme
const drawnPrintStyles = (size: string) => `
@page { size: ${size}; margin: 10mm; }
html { color-scheme: light !important; background: #fff; }
body { margin: 0; background: #fff;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
app-chart svg { max-width: 100%; height: auto; }
.print-heading { margin-bottom: 12px; }
.print-heading h1 { margin: 0; font: var(--mat-sys-headline-small); }
.print-heading p { margin: 2px 0 0; font: var(--mat-sys-body-medium); }
`;

/**
 * What's drawn in `area` as a page to print or save as a PDF
 * (`printDocument`), under `heading`: a copy without what `omitted`
 * matches, styled with the app's own styles and then `styles`. The sheet is
 * wide and light whatever the screen is: a phone's cards are tables again
 * (`appStackable`), and a chart is drawn anew (`printAs`).
 */
export const drawnPrintDocument = (
  area: HTMLElement,
  heading: PrintHeading,
  { omitted, styles = "", size = "A4 landscape" }: DrawnPrintOptions = {},
): string => {
  const { ownerDocument: document } = area;
  const content = document.createElement("div");
  content.innerHTML = area.innerHTML;
  const copies = content.querySelectorAll("*");
  area.querySelectorAll("*").forEach((element, index) => {
    const draw = paperDrawings.get(element);
    if (draw) copies[index].innerHTML = draw();
  });
  content.querySelectorAll("table.stacked").forEach((table) => {
    table.classList.remove("stacked");
  });
  if (omitted) {
    content.querySelectorAll(omitted).forEach((element) => {
      element.remove();
    });
  }
  const appStyles = Array.from(
    document.head.querySelectorAll('style, link[rel="stylesheet"]'),
    (element) => element.outerHTML,
  ).join("");
  const title = escapeHtml(heading.title);
  return `<!doctype html><html lang="${escapeHtml(document.documentElement.lang)}"><head><meta charset="utf-8">
<base href="${escapeHtml(document.baseURI)}"><title>${title}</title>${appStyles}<style>${drawnPrintStyles(size)}${styles}</style></head>
<body><header class="print-heading"><h1>${title}</h1><p>${escapeHtml(heading.subtitle)}</p><p>${escapeHtml(heading.printedOn)}</p></header>
${content.innerHTML}</body></html>`;
};
