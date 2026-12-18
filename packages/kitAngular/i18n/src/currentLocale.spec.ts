import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { injectCurrentLocale } from "./currentLocale";

describe("injectCurrentLocale", () => {
  let spectator: SpectatorInjectionContext;
  const createInjectionContext = createInjectionContextFactory({
    providers: [provideTranslateService()],
  });

  beforeEach(() => (spectator = createInjectionContext()));

  it("Should be undefined until a language is set, then follow it", () => {
    // Arrange
    const locale = spectator.runInInjectionContext(injectCurrentLocale);
    // Assert
    expect(locale()).toBeUndefined();
    // Act
    spectator.inject(TranslateService).use("en-US");
    // Assert
    expect(locale()).toBe("en-US");
  });

  it("Should start with the current language", () => {
    // Arrange
    spectator.inject(TranslateService).use("pt-BR");
    // Act
    const locale = spectator.runInInjectionContext(injectCurrentLocale);
    // Assert
    expect(locale()).toBe("pt-BR");
  });
});
