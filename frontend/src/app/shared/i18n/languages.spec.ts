import { LanguagesEnum, t } from "@app/shared/i18n/translations/translationKey";
import {
  createServiceFactory,
  SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { I18nService } from "@elvis8899/kit-angular/i18n";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";

// The app's languages are the specs' too (testSetup.ts)
describe("languages", () => {
  let spectator: SpectatorService<I18nService>;
  const createService = createServiceFactory({
    service: I18nService,
    providers: [provideTranslateService()],
  });

  beforeEach(() => {
    localStorage.removeItem("language");
    spectator = createService();
  });
  afterEach(() => {
    localStorage.removeItem("language");
  });

  it("Should start in Portuguese", async () => {
    await spectator.service.ready;
    expect(spectator.service.language).toBe(LanguagesEnum.PT_BR);
    expect(spectator.service.languages).toEqual(["pt-BR", "en-US"]);
  });

  it.each([
    [LanguagesEnum.PT_BR, "Cancelar", "Usuário criado com sucesso"],
    [LanguagesEnum.EN_US, "Cancel", "User created successfully"],
  ])(
    "Should have the core's and the pages' texts in %s",
    async (language, cancel, created) => {
      await spectator.service.setLanguage(language);
      await spectator.service.loadPages();
      const translate = spectator.inject(TranslateService);
      expect(translate.instant(t("common.cancel"))).toBe(cancel);
      expect(translate.instant(t("users.created"))).toBe(created);
    },
  );
});
