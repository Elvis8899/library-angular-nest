import {
  drawnPrintDocument,
  escapeHtml,
  printAs,
  printDocument,
  type DrawnPrintOptions,
} from "./printDocument";

describe("escapeHtml", () => {
  it("Should make text safe in a page's text and attributes", () => {
    expect(escapeHtml(`<a href="x" id='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; id=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
    );
    expect([escapeHtml(null), escapeHtml(undefined), escapeHtml(0)]).toEqual([
      "",
      "",
      "0",
    ]);
  });
});

describe("printDocument", () => {
  it("Should print once through a frame removed after", () => {
    // Arrange
    const html = "<!doctype html><title>Recibo</title><p>x</p>";
    printDocument(html);
    const frame = document.querySelector("iframe")!;
    const view = frame.contentWindow!;
    // happy-dom's frames have no print of their own to spy on
    const print = vi.fn();
    view.print = print;
    // Act: one that loads again doesn't print again
    frame.dispatchEvent(new Event("load"));
    frame.dispatchEvent(new Event("load"));
    // Assert
    expect(frame.srcdoc).toBe(html);
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(print).toHaveBeenCalledOnce();
    // Act
    view.dispatchEvent(new Event("afterprint"));
    // Assert
    expect(document.querySelector("iframe")).toBeNull();
  });
});

describe("drawnPrintDocument", () => {
  const heading = {
    title: "Produção <A>",
    subtitle: "Novembro",
    printedOn: "Impresso em 13/11/2026",
  };
  const pageOf = (options?: DrawnPrintOptions) => {
    const area = document.createElement("div");
    area.innerHTML = `<p class="kept">12</p><button>Filtrar</button>`;
    return new DOMParser().parseFromString(
      drawnPrintDocument(area, heading, options),
      "text/html",
    );
  };
  const stylesOf = (page: Document) =>
    Array.from(page.querySelectorAll("style"), (style) => style.textContent);

  afterEach(() => {
    document.documentElement.lang = "";
    document.head.querySelector("[data-app]")?.remove();
  });

  it("Should copy what's drawn under its heading, without what's omitted", () => {
    const page = pageOf({ omitted: "button" });

    expect(page.title).toBe("Produção <A>");
    expect(
      Array.from(
        page.querySelectorAll(".print-heading > *"),
        (line) => line.textContent,
      ),
    ).toEqual(["Produção <A>", "Novembro", "Impresso em 13/11/2026"]);
    expect(page.querySelector(".kept")).toHaveText("12");
    expect(page.querySelector("button")).toBeNull();
    expect(pageOf().querySelector("button")).not.toBeNull();
  });

  it("Should take the app's styles, then the print's, on the sheet asked for", () => {
    // Arrange
    const app = document.createElement("style");
    app.dataset["app"] = "";
    app.textContent = ".kept { color: red; }";
    document.head.append(app);
    // Act
    const styles = stylesOf(
      pageOf({ styles: ".kept { color: black; }", size: "A5" }),
    );
    // Assert
    expect(styles.at(-2)).toBe(".kept { color: red; }");
    expect(styles.at(-1)).toContain("size: A5;");
    expect(styles.at(-1)).toMatch(/\.kept { color: black; }$/);
    expect(stylesOf(pageOf()).at(-1)).toContain("size: A4 landscape;");
  });

  it("Should print a phone's cards as a table, and a drawing as paper takes it", () => {
    // Arrange
    const area = document.createElement("div");
    area.innerHTML =
      '<table class="data-table stacked"></table><p class="drawing">dark</p>';
    printAs(area.querySelector(".drawing")!, () => "light");
    // Act
    const html = drawnPrintDocument(area, heading);
    // Assert
    expect(html).toContain(
      '<table class="data-table"></table><p class="drawing">light</p>',
    );
    // The screen keeps its own
    expect(area.innerHTML).toContain("stacked");
    expect(area.innerHTML).toContain("dark");
  });

  it("Should be in the page's language", () => {
    document.documentElement.lang = "en-US";
    expect(pageOf().documentElement.lang).toBe("en-US");
  });
});
