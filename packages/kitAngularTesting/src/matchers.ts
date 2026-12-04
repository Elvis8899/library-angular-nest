/**
 * DOM matchers, registered once in the test runner's setup file with
 * `expect.extend(domMatchers)`:
 * `expect(spectator.query("h2")).toHaveText("Título")`. Each takes what a
 * query answers, an element, a list of them or null; a selector string
 * isn't one (query it first). On a list, `toHaveAttribute` and `toHaveValue`
 * read the first element, `toExist`, `toHaveClass`, `toBeDisabled` and
 * `toBeChecked` pass when any element does, and the text ones read the
 * elements' texts together; given an array, the text and value ones expect
 * one per element, in order, as many as there are.
 *
 * `toHaveText` and `toContainText` read a text as a person does and as
 * `textOf` does, its spaces and line breaks (non-breaking ones too)
 * collapsed into one space and trimmed, and the expected one the same way:
 * `toHaveText` is the whole text, `toContainText` a part of it, as in
 * Playwright (Spectator's `toHaveText` is a part of it: `toContainText`
 * here). `toHaveExactText` compares the text as it is, spaces and all, and
 * `toHaveExactTrimmedText` only trimmed.
 */
export interface DomMatchers<R = unknown> {
  /** An element, a component a query found, or a list of at least one */
  toExist(): R;
  /**
   * Its text, spaces collapsed and trimmed, is `text` (collapsed the same
   * way); an array, each element's in order; a function, it says yes
   */
  toHaveText(text: string | string[] | ((text: string) => boolean)): R;
  /** As toHaveText, its text containing `text` rather than being it */
  toContainText(text: string | string[]): R;
  /** Its text, untrimmed and uncollapsed, is exactly `text` */
  toHaveExactText(text: string | string[]): R;
  /** Its text, trimmed but uncollapsed, is exactly `text` trimmed */
  toHaveExactTrimmedText(text: string | string[]): R;
  /** Has the class; an array, those classes in that order */
  toHaveClass(className: string | string[]): R;
  /** Has the attribute, with that value when one is given */
  toHaveAttribute(name: string, value?: string): R;
  /** A form control's value; an array, each element's in order */
  toHaveValue(value: string | string[]): R;
  /** Matches :disabled */
  toBeDisabled(): R;
  /** Matches :checked */
  toBeChecked(): R;
}

// The augmentation adds the matchers, with Vitest's type parameters
/* eslint-disable @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars */
declare module "vitest" {
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > extends DomMatchers<R> {}
}
/* eslint-enable @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars */

const elementsOf = (actual: unknown): Element[] => {
  if (actual === null || actual === undefined) return [];
  if (actual instanceof Element) return [actual];
  if (Array.isArray(actual) || actual instanceof NodeList) {
    return Array.from(actual as ArrayLike<unknown>).filter(
      (item): item is Element => item instanceof Element,
    );
  }
  throw new TypeError(
    `Expected an element, a list of them or null, got ${typeof actual === "string" ? `the string "${actual}" (query it first)` : Object.prototype.toString.call(actual)}`,
  );
};

const describe = (elements: Element[]): string =>
  elements.length
    ? elements.map((element) => element.outerHTML.slice(0, 120)).join(", ")
    : "nothing";

/** How a matcher reads a text: as it is, trimmed, or as `textOf` does */
type Reading = "exact" | "trimmed" | "collapsed";

const read = (text: string, reading: Reading): string =>
  reading === "exact"
    ? text
    : reading === "trimmed"
      ? text.trim()
      : text.replace(/\s+/g, " ").trim();

const textOf = (elements: Element[], reading: Reading): string =>
  read(elements.map((element) => element.textContent).join(""), reading);

interface TextRule {
  exact: boolean;
  reading: Reading;
}

const sameText = (
  actual: unknown,
  expected: string | string[] | ((text: string) => boolean),
  { exact, reading }: TextRule,
) => {
  const elements = elementsOf(actual);
  const matches = (text: string, wanted: string) =>
    exact
      ? text === read(wanted, reading)
      : text.includes(read(wanted, reading));
  const kind = !exact
    ? "text containing"
    : reading === "collapsed"
      ? "text"
      : reading === "exact"
        ? "exact text"
        : "exact trimmed text";
  if (Array.isArray(expected)) {
    const texts = elements.map((element) => textOf([element], reading));
    const pass =
      texts.length === expected.length &&
      texts.every((text, i) => matches(text, expected[i]));
    return {
      pass,
      message: () =>
        `Expected the elements${pass ? " not" : ""} to have ${kind} ${JSON.stringify(expected)}, but had ${JSON.stringify(texts)}`,
    };
  }
  const text = textOf(elements, reading);
  const pass =
    typeof expected === "function" ? expected(text) : matches(text, expected);
  return {
    pass,
    message: () =>
      `Expected ${describe(elements)}${pass ? " not" : ""} to have ${kind} ${typeof expected === "function" ? "matching the function" : JSON.stringify(expected)}, but had ${JSON.stringify(text)}`,
  };
};

const valueOf = (element: Element): unknown =>
  "value" in element ? element.value : undefined;

/** The matchers, for `expect.extend(domMatchers)` */
export const domMatchers = {
  toExist(actual: unknown) {
    // A component a query found (`query(XComponent)`) exists too
    const found =
      Array.isArray(actual) || actual instanceof NodeList
        ? actual.length > 0
        : actual !== null && actual !== undefined;
    return {
      pass: found,
      message: () =>
        found
          ? `Expected ${actual instanceof Element ? describe([actual]) : "nothing"} not to exist`
          : "Expected something to exist",
    };
  },
  toHaveText(
    actual: unknown,
    expected: string | string[] | ((text: string) => boolean),
  ) {
    return sameText(actual, expected, { exact: true, reading: "collapsed" });
  },
  toContainText(actual: unknown, expected: string | string[]) {
    return sameText(actual, expected, { exact: false, reading: "collapsed" });
  },
  toHaveExactText(actual: unknown, expected: string | string[]) {
    return sameText(actual, expected, { exact: true, reading: "exact" });
  },
  toHaveExactTrimmedText(actual: unknown, expected: string | string[]) {
    return sameText(actual, expected, { exact: true, reading: "trimmed" });
  },
  toHaveClass(actual: unknown, expected: string | string[]) {
    const elements = elementsOf(actual);
    const wanted = Array.isArray(expected) ? expected.join(" ") : expected;
    // Spectator's (jQuery's hasClass): the names in that order, on any element
    const pass = elements.some((element) =>
      ` ${(element.getAttribute("class") ?? "").replace(/\s+/g, " ")} `.includes(
        ` ${wanted} `,
      ),
    );
    return {
      pass,
      message: () =>
        `Expected ${describe(elements)}${pass ? " not" : ""} to have class "${wanted}"`,
    };
  },
  toHaveAttribute(actual: unknown, name: string, value?: string) {
    const elements = elementsOf(actual);
    const found = elements[0]?.getAttribute(name) ?? undefined;
    const pass = value === undefined ? found !== undefined : found === value;
    return {
      pass,
      message: () =>
        `Expected ${describe(elements)}${pass ? " not" : ""} to have attribute "${name}"${value === undefined ? "" : ` "${value}"`}, but had ${JSON.stringify(found)}`,
    };
  },
  toHaveValue(actual: unknown, expected: string | string[]) {
    const elements = elementsOf(actual);
    if (Array.isArray(expected)) {
      const values = elements.map(valueOf);
      const pass =
        values.length === expected.length &&
        values.every((value, i) => value === expected[i]);
      return {
        pass,
        message: () =>
          `Expected the elements${pass ? " not" : ""} to have the values ${JSON.stringify(expected)}, but had ${JSON.stringify(values)}`,
      };
    }
    const value = elements[0] && valueOf(elements[0]);
    const pass = value === expected;
    return {
      pass,
      message: () =>
        `Expected ${describe(elements)}${pass ? " not" : ""} to have the value ${JSON.stringify(expected)}, but had ${JSON.stringify(value)}`,
    };
  },
  toBeDisabled(actual: unknown) {
    const elements = elementsOf(actual);
    const pass = elements.some((element) => element.matches(":disabled"));
    return {
      pass,
      message: () =>
        `Expected ${describe(elements)}${pass ? " not" : ""} to be disabled`,
    };
  },
  toBeChecked(actual: unknown) {
    const elements = elementsOf(actual);
    const pass = elements.some((element) => element.matches(":checked"));
    return {
      pass,
      message: () =>
        `Expected ${describe(elements)}${pass ? " not" : ""} to be checked`,
    };
  },
};
