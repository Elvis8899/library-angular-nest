import {
  currencyFormat,
  MONEY_FORMAT,
  provideKitTexts,
} from "@elvis8899/kit-angular/i18n";

/** The texts the kit's screen pieces show, for the app and its specs. */
export const kitTexts = provideKitTexts({
  noResults: "common.noResults",
  loading: "common.loading",
  save: "common.save",
  confirm: "common.confirm",
  cancel: "common.cancel",
  back: "common.back",
  close: "common.close",
  moreActions: "common.moreActions",
  moreInfo: "common.moreInfo",
  scrollableTable: "common.scrollableTable",
  searchSelect: {
    search: "searchSelect.search",
    found: "searchSelect.found",
    none: "searchSelect.none",
    inactive: "searchSelect.inactive",
  },
  theme: {
    label: "theme.label",
    auto: "theme.auto",
    light: "theme.light",
    dark: "theme.dark",
  },
  unsavedChanges: {
    title: "unsavedChanges.title",
    page: "unsavedChanges.page",
    dialog: "unsavedChanges.dialog",
    discard: "unsavedChanges.discard",
  },
  paginator: {
    itemsPerPage: "paginator.itemsPerPage",
    nextPage: "paginator.nextPage",
    previousPage: "paginator.previousPage",
    firstPage: "paginator.firstPage",
    lastPage: "paginator.lastPage",
    empty: "paginator.empty",
    range: "paginator.range",
  },
});

/** The money the app writes: reais. */
export const money = {
  provide: MONEY_FORMAT,
  useValue: currencyFormat("BRL"),
};
