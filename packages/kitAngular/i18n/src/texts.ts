import {
  EnvironmentProviders,
  inject,
  InjectionToken,
  makeEnvironmentProviders,
} from "@angular/core";

/**
 * The keys of the app's texts, which it registers once by declaration
 * merging, as it does its routes (`ApiRegister`):
 *
 *   declare module "@elvis8899/kit-angular/i18n" {
 *     interface TextRegister {
 *       key: TranslationKey;
 *     }
 *   }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merged into
export interface TextRegister {}

/** A key of the app's texts (`TextRegister`), what every input that takes a
 * text takes; any string until the app registers its own. */
export type TextKey = TextRegister extends { key: infer Key extends string }
  ? Key
  : string;

/** What a text's placeholders take. */
export type TextParams = Record<string, unknown>;

/** The texts the kit's own screen pieces show, each a key of the app's. */
export interface KitTexts {
  /** An empty table: "No results". */
  noResults: TextKey;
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
  theme: {
    label: TextKey;
    auto: TextKey;
    light: TextKey;
    dark: TextKey;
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
