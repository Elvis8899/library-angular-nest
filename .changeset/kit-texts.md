---
"@elvis8899/kit-angular": minor
---

`@elvis8899/kit-angular/i18n`, a new entry: how an app gives the kit its texts. `TextRegister` (the main entry's, beside `ApiRegister`) takes the app's translation keys by declaration merging, so every input of the kit's that takes a text is typed by them, and `provideKitTexts({ … })` the keys of the few the kit's pieces show by themselves; a missing one doesn't compile. With it, what the apps copied: `PluralParser` and `provideTranslations()`, `injectCurrentLocale()` (which no longer registers pt-BR's formats: the app does, `registerLocaleData(localePt, "pt-BR")`, and its specs' setup), and, in `@elvis8899/kit-angular/paginator`, `TranslatedPaginatorIntl`.

`@ngx-translate/core` (18) is a new optional peer, which every entry but the main one needs.
