import { createInjectionContextFactory } from "@elvis8899/kit-angular-testing";
import { TranslateParser, TranslateService } from "@ngx-translate/core";
import { PluralParser, provideTranslations } from "./pluralParser";

describe("PluralParser", () => {
  const parser = new PluralParser();
  const text = (expr: string, params: Record<string, unknown>) =>
    parser.interpolate(expr, params);

  it.each([
    [1, "1 item"],
    [-1, "-1 item"],
    [0, "0 itens"],
    [3, "3 itens"],
    ["1", "1 item"],
    ["1.000", "1.000 itens"],
  ])("Should pick the word for %s", (count, expected) => {
    // Assert
    expect(text("{{count}} {{count|item|itens}}", { count })).toBe(expected);
  });

  it("Should take words with spaces, and each count its own", () => {
    // Assert
    expect(
      text(
        "{{added}} {{added|adicionado|adicionados}}, {{skipped}} {{ skipped|já estava|já estavam }} na lista",
        { added: 2, skipped: 1 },
      ),
    ).toBe("2 adicionados, 1 já estava na lista");
  });

  it("Should leave a text whose count isn't given, or with other than two words, as written", () => {
    // Assert
    expect(text("{{count|item|itens}}", {})).toBe("{{count|item|itens}}");
    expect(text("{{count|item}}", { count: 2 })).toBe("2");
    expect(text("{{name}}", { name: "Ana" })).toBe("Ana");
  });

  describe("In the app", () => {
    const createContext = createInjectionContextFactory({
      providers: [provideTranslations()],
    });

    it("Should be the parser of the translations' service", () => {
      // Arrange
      const context = createContext();
      const translate = context.inject(TranslateService);
      translate.setTranslation("pt-BR", {
        items: "{{count}} {{count|item|itens}}",
      });
      translate.use("pt-BR");
      // Assert
      expect(context.inject(TranslateParser)).toBeInstanceOf(PluralParser);
      expect(translate.instant("items", { count: 1 })).toBe("1 item");
    });
  });
});
