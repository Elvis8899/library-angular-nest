---
"@elvis8899/kit-angular": minor
---

The tables of figures, the search fields and the numbers are the kit's (the README's "Report tables", "Screen pieces" and "Numbers"):

- in `@elvis8899/kit-angular/table`: `app-report-table` with `ReportColumn`, `ReportTotals`, `summedTotals` and `appReportCell`, and `[appStackable]`, a phone's table as cards;
- in `@elvis8899/kit-angular/forms`: `app-search-field` (`[(text)]` or `[control]`), `app-search-select`, `app-person-select` and `injectShowFirstInvalid`;
- in `@elvis8899/kit-angular/i18n`: the `money`, `qty` and `volume` pipes, `MONEY_FORMAT`, `currencyFormat`, `unitFormat`, `qtyFormat`, `volumeFormat` and `injectNumberFormat`;
- `matchesWords` in the main entry, and `@elvis8899/kit-angular/styles`, the Sass of `.data-table`, `.table-scroll` and `.scroll-fade`.

An app deletes its copies, provides `MONEY_FORMAT` in its config and its specs' setup, gives `KitTexts` its `scrollableTable` and `searchSelect` texts, and puts `@use "@elvis8899/kit-angular/styles"` in its `styles.scss` in place of its own rules for those classes.
