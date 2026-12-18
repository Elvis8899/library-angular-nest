import {
  EnvironmentProviders,
  inject,
  InjectionToken,
  makeEnvironmentProviders,
} from "@angular/core";
import type { TextKey } from "@elvis8899/kit-angular";

/** The texts the kit's own screen pieces show, each a key of the app's. */
export interface KitTexts {
  /** An empty table: "No results". */
  noResults: TextKey;
  /** Said to a screen reader of a progress bar: "Loading". Without it the
   * bars have no name. */
  loading?: TextKey;
  save: TextKey;
  confirm: TextKey;
  cancel: TextKey;
  /** The dismiss of a dialog whose action removes or ends something, where
   * "Cancel" would read as the action itself: "Back". */
  back: TextKey;
  close: TextKey;
  /** A ⋮ button: "More actions". */
  moreActions: TextKey;
  /** An ⓘ button: "More information". */
  moreInfo: TextKey;
  /** A table's box a keyboard can scroll: "Table: scroll for more". */
  scrollableTable: TextKey;
  /** What `app-search-select` and `app-person-select` say; an app without
   * them leaves it out. */
  searchSelect?: {
    /** The search at the top of the list: "Type to filter". */
    search: TextKey;
    /** Said to a screen reader as it filters; takes `count`. */
    found: TextKey;
    none: TextKey;
    /** After the name of an inactive one still picked: "inactive". */
    inactive: TextKey;
  };
  theme: {
    label: TextKey;
    auto: TextKey;
    light: TextKey;
    dark: TextKey;
  };
  /** What `app-chart` says; an app without charts leaves it out. */
  chart?: {
    /** With every series hidden: "Pick at least one series above". */
    pickOne: TextKey;
    /** The charts' figures as a table, for a screen reader: the heading of
     * the categories' column ("Period") and of the notes' ("Notes"). */
    category: TextKey;
    notes: TextKey;
  };
  /** The question before dropping changes not saved (`provideUnsavedChanges`,
   * `unsavedChangesGuard`). */
  unsavedChanges: {
    title: TextKey;
    /** Leaving the page that has them. */
    page: TextKey;
    /** Closing the dialog that has them. */
    dialog: TextKey;
    /** The button that drops them. */
    discard: TextKey;
  };
  paginator: {
    itemsPerPage: TextKey;
    nextPage: TextKey;
    previousPage: TextKey;
    firstPage: TextKey;
    lastPage: TextKey;
    /** With no items; takes `length`: "0 of {{length}}". */
    empty: TextKey;
    /** Takes `start`, `end` and `length`. */
    range: TextKey;
  };
}

const KIT_TEXTS = new InjectionToken<KitTexts>(
  "The kit's texts: provideKitTexts(…)",
);

/** Gives the kit's pieces their texts: in the app's config and in its
 * specs' setup. */
export const provideKitTexts = (texts: KitTexts): EnvironmentProviders =>
  makeEnvironmentProviders([{ provide: KIT_TEXTS, useValue: texts }]);

/** The keys the app gave (`provideKitTexts`). */
export const injectKitTexts = (): KitTexts => inject(KIT_TEXTS);

/** Those of a piece an app may not use, which it can't show without. */
export const injectTextsOf = <Piece extends "chart" | "searchSelect">(
  piece: Piece,
): NonNullable<KitTexts[Piece]> => {
  const texts = injectKitTexts()[piece];
  if (!texts) throw new Error(`provideKitTexts needs ${piece}'s texts`);
  return texts;
};
