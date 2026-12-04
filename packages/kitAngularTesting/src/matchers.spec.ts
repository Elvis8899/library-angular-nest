import { domMatchers } from "./matchers";

// The setup registers them too; extending again replaces them with the same
expect.extend(domMatchers);

/** The DOM matchers, on elements built here */
const element = (html: string): Element => {
  const holder = document.createElement("div");
  holder.innerHTML = html.trim();
  return holder.firstElementChild!;
};
const list = (...html: string[]): Element[] => html.map(element);

describe("matchers", () => {
  describe("toHaveText", () => {
    it("Should match the whole text, spaces collapsed and trimmed on both sides", () => {
      const title = element(
        "<h2>\n  Fornecedor\n  <small>de   madeira</small>\n</h2>",
      );
      expect(title).toHaveText("Fornecedor de madeira");
      expect(title).toHaveText("  Fornecedor   de madeira ");
      expect(title).not.toHaveText("Fornecedor");
      expect(element("<p>10 Kz</p>")).toHaveText("10 Kz");
    });

    it("Should take one whole text per element, as many as there are", () => {
      const items = list("<li>Ana</li>", "<li> Bia </li>");
      expect(items).toHaveText(["Ana", "Bia"]);
      expect(items).not.toHaveText(["Ana"]);
      expect(items).not.toHaveText(["Ana", "Bi"]);
    });

    it("Should read a list's texts together, and nothing as empty", () => {
      expect(list("<b>A</b>", "<b>B</b>")).toHaveText("AB");
      expect(null).toHaveText("");
      expect(null).not.toHaveText("A");
    });

    it("Should ask a function about the text", () => {
      expect(element("<p> a  b </p>")).toHaveText((text) => text === "a b");
    });

    it("Should say what it expected and what it found", () => {
      expect(() => {
        expect(element("<p>Bia</p>")).toHaveText("Ana");
      }).toThrow('Expected <p>Bia</p> to have text "Ana", but had "Bia"');
      expect(() => {
        expect(list("<li>Bia</li>")).toHaveText(["Ana"]);
      }).toThrow('Expected the elements to have text ["Ana"], but had ["Bia"]');
      expect(() => {
        expect(null).toHaveText("Ana");
      }).toThrow('Expected nothing to have text "Ana", but had ""');
    });

    it("Should refuse a selector string, which isn't an element", () => {
      expect(() => {
        expect("h2").toHaveText("x");
      }).toThrow(
        'Expected an element, a list of them or null, got the string "h2" (query it first)',
      );
    });
  });

  describe("toContainText", () => {
    it("Should match a part of the text, read the same way", () => {
      const row = element(
        "<div><span>Ana</span><span>\n  Operadora  </span></div>",
      );
      expect(row).toContainText("Ana");
      expect(row).toContainText("a Operad");
      expect(row).not.toContainText("Bia");
      expect(list("<li>Ana Souza</li>", "<li>Bia</li>")).toContainText([
        "Souza",
        "Bia",
      ]);
      expect(() => {
        expect(row).toContainText("Bia");
      }).toThrow(/to have text containing "Bia"/);
    });
  });

  describe("toHaveExactText", () => {
    it("Should compare the text as it is, spaces and all", () => {
      expect(element("<p> A  B </p>")).toHaveExactText(" A  B ");
      expect(element("<p> A  B </p>")).not.toHaveExactText("A B");
      expect(() => {
        expect(element("<p>A</p>")).toHaveExactText("B");
      }).toThrow(/to have exact text "B"/);
    });
  });

  describe("toHaveExactTrimmedText", () => {
    it("Should compare the text trimmed, its inner spaces kept", () => {
      expect(element("<p> A  B </p>")).toHaveExactTrimmedText("A  B");
      expect(element("<p> A  B </p>")).toHaveExactTrimmedText(" A  B\n");
      expect(element("<p> A  B </p>")).not.toHaveExactTrimmedText("A B");
      expect(list("<li> A </li>", "<li>B</li>")).toHaveExactTrimmedText([
        "A",
        "B",
      ]);
      expect(() => {
        expect(element("<p>A</p>")).toHaveExactTrimmedText("B");
      }).toThrow(/to have exact trimmed text "B"/);
    });
  });

  describe("toExist", () => {
    it("Should pass for an element, a component or a list of at least one", () => {
      expect(element("<p></p>")).toExist();
      expect({ component: true }).toExist();
      expect(list("<p></p>")).toExist();
      expect(null).not.toExist();
      expect(undefined).not.toExist();
      expect([]).not.toExist();
      expect(() => {
        expect(null).toExist();
      }).toThrow("Expected something to exist");
      expect(() => {
        expect(element("<i>x</i>")).not.toExist();
      }).toThrow("Expected <i>x</i> not to exist");
    });
  });

  describe("toHaveClass", () => {
    it("Should find the classes, in that order, on any element", () => {
      const chip = element('<span class="chip  chip-error big"></span>');
      expect(chip).toHaveClass("chip-error");
      expect(chip).toHaveClass(["chip", "chip-error"]);
      expect(chip).not.toHaveClass(["chip-error", "chip"]);
      expect(chip).not.toHaveClass("chip-err");
      expect(list("<i></i>", '<i class="on"></i>')).toHaveClass("on");
    });
  });

  describe("toHaveAttribute", () => {
    it("Should find the attribute of the first element, with its value when given", () => {
      const link = element('<a href="/x" aria-current="page">X</a>');
      expect(link).toHaveAttribute("href");
      expect(link).toHaveAttribute("aria-current", "page");
      expect(link).not.toHaveAttribute("aria-current", "step");
      expect(link).not.toHaveAttribute("download");
      expect(() => {
        expect(link).toHaveAttribute("href", "/y");
      }).toThrow(/to have attribute "href" "\/y", but had "\/x"/);
    });
  });

  describe("toHaveValue", () => {
    it("Should read a field's value, or each one's in order", () => {
      const name = element('<input value="Ana" />');
      expect(name).toHaveValue("Ana");
      expect(name).not.toHaveValue("Bia");
      expect(list('<input value="1" />', '<input value="2" />')).toHaveValue([
        "1",
        "2",
      ]);
      expect(element("<p></p>")).not.toHaveValue("");
      expect(() => {
        expect(name).toHaveValue("Bia");
      }).toThrow(/to have the value "Bia", but had "Ana"/);
    });
  });

  describe("toBeDisabled and toBeChecked", () => {
    it("Should match :disabled and :checked", () => {
      expect(element("<button disabled></button>")).toBeDisabled();
      expect(element("<button></button>")).not.toBeDisabled();
      expect(element('<input type="checkbox" checked />')).toBeChecked();
      expect(element('<input type="checkbox" />')).not.toBeChecked();
      expect(null).not.toBeDisabled();
    });
  });

  describe("their messages", () => {
    const failure = (assertion: () => void): string => {
      try {
        assertion();
      } catch (error) {
        return (error as Error).message;
      }
      throw new Error("The assertion passed");
    };

    it("Should say what each expected, with or without not", () => {
      const items = list("<li>Ana</li>", "<li>Bia</li>");
      const field = element('<input class="a b" value="x" disabled />');
      const box = element('<input type="checkbox" checked />');
      expect([
        failure(() => {
          expect(items).not.toHaveText(["Ana", "Bia"]);
        }),
        failure(() => {
          expect(element("<p>a</p>")).toHaveText(() => false);
        }),
        failure(() => {
          expect(element("<p>a</p>")).not.toHaveText("a");
        }),
        failure(() => {
          expect({}).not.toExist();
        }),
        failure(() => {
          expect(field).toHaveClass("c");
        }),
        failure(() => {
          expect(field).not.toHaveClass("a");
        }),
        failure(() => {
          expect(field).toHaveAttribute("title");
        }),
        failure(() => {
          expect(field).not.toHaveAttribute("value", "x");
        }),
        failure(() => {
          expect([field]).toHaveValue(["y"]);
        }),
        failure(() => {
          expect([field]).not.toHaveValue(["x"]);
        }),
        failure(() => {
          expect(field).not.toHaveValue("x");
        }),
        failure(() => {
          expect(field).not.toBeDisabled();
        }),
        failure(() => {
          expect(box).toBeDisabled();
        }),
        failure(() => {
          expect(box).not.toBeChecked();
        }),
        failure(() => {
          expect(field).toBeChecked();
        }),
        failure(() => {
          expect(5).toHaveText("5");
        }),
      ]).toEqual([
        'Expected the elements not to have text ["Ana","Bia"], but had ["Ana","Bia"]',
        'Expected <p>a</p> to have text matching the function, but had "a"',
        'Expected <p>a</p> not to have text "a", but had "a"',
        "Expected nothing not to exist",
        `Expected ${field.outerHTML} to have class "c"`,
        `Expected ${field.outerHTML} not to have class "a"`,
        `Expected ${field.outerHTML} to have attribute "title", but had undefined`,
        `Expected ${field.outerHTML} not to have attribute "value" "x", but had "x"`,
        'Expected the elements to have the values ["y"], but had ["x"]',
        'Expected the elements not to have the values ["x"], but had ["x"]',
        `Expected ${field.outerHTML} not to have the value "x", but had "x"`,
        `Expected ${field.outerHTML} not to be disabled`,
        `Expected ${box.outerHTML} to be disabled`,
        `Expected ${box.outerHTML} not to be checked`,
        `Expected ${field.outerHTML} to be checked`,
        "Expected an element, a list of them or null, got [object Number]",
      ]);
    });
  });
});
