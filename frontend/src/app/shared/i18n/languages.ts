import { ptBR } from "@app/shared/i18n/translations/pt-BR";
import { LanguagesEnum, t } from "@app/shared/i18n/translations/translationKey";
import { provideLanguages } from "@elvis8899/kit-angular/i18n";
import { environment } from "@env/environment";

/** The app's languages, for the app and its specs. A language's texts come
 * in two parts: core (the login, the layout, the API's errors) and pages,
 * loaded with the layout. Only pt-BR's core is in the bundle; the rest are
 * chunks loaded when needed. */
export const languages = provideLanguages({
  texts: {
    [LanguagesEnum.PT_BR]: {
      core: () => ptBR,
      pages: () =>
        import("@app/shared/i18n/translations/pages.pt-BR").then(
          (m) => m.ptBRPages,
        ),
    },
    [LanguagesEnum.EN_US]: {
      core: () =>
        import("@app/shared/i18n/translations/en-US").then((m) => m.enUS),
      pages: () =>
        import("@app/shared/i18n/translations/pages.en-US").then(
          (m) => m.enUSPages,
        ),
    },
  },
  fallback: environment.defaultLanguage,
  appTitle: t("app.home"),
  notLoaded: t("app.languageNotLoaded"),
});
