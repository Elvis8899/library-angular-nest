---
"@elvis8899/kit-angular": minor
---

The app's language is the kit's: `I18nService` and `provideLanguages({ texts, fallback, appTitle, notLoaded, titles })`, in `/i18n` (the README's "Languages"). It loads each language's texts before using it, in two parts, remembers the choice, and keeps `<html lang>` and the tab's title.

An app that deletes its own service: gives the languages' loaders to `provideLanguages`, in its config and its specs' setup, and imports this one in its place. `languages` is an array where `supportedLanguages` was a signal, and there's no `init`, `setTitle` nor `setLanguage("")`. The language is saved only once the person picks one. `notLoaded` is a text of the app's: what's said when a language picked can't load ("Reload the page to use this language"), where `setLanguage` was rejected.
