---
"@elvis8899/kit-angular": minor
"@elvis8899/kit-angular-testing": minor
---

The screen pieces every app copied are the kit's, with the selectors and inputs they had (the README's "Screen pieces", and "Styles" for the CSS variables they read):

- in `@elvis8899/kit-angular/material`: `app-page-header` (with `titleParams`, the ⓘ `hint` and the actions `appPageMore` folds into a ⋮ menu on a phone), `*appLoaded` and `app-load-state`, `app-row-actions`, `app-dialog-actions` (`closeOnly`, and open while `busy`), `[appHint]`, `app-info-hint` and `app-theme-toggle`;
- in `@elvis8899/kit-angular/table`: `app-customized-table`;
- in `@elvis8899/kit-angular/forms`: `app-form-card` and `app-suggestions`;
- in the main entry: `PaginatedDataSource`, `pageQuery` and the page requests' types, `ThemeService` with `DEFAULT_THEME` (the choice until the user makes one), `matching`, `[appSelectOnFocus]`, `[appScrollArea]`, `readPreference`, `readPreferenceText` and `writePreference`;
- in kit-angular-testing: `screenSizeTesting()` (a phone or a desk for `injectIsSmallScreen`) and `blockStorage()`.

An app deletes its copies and imports these, after `provideKitTexts` (the `i18n` entry). What differs from the copies: an `appPageMore` button hides itself, so the app's `.page-header-folded .page-more` style and both classes go; `ThemeService` stores every choice, the system's included, and sets `light dark` on `<html>` for it. `@angular/forms` is a new optional peer (Material's own), and `@angular/cdk` a peer of kit-angular-testing.
