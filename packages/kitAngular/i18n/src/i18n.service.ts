import { DOCUMENT } from "@angular/common";
import {
  computed,
  effect,
  EnvironmentProviders,
  inject,
  Injectable,
  InjectionToken,
  makeEnvironmentProviders,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, NavigationEnd, Router } from "@angular/router";
import type { TextKey } from "@elvis8899/kit-angular";
import {
  Logger,
  readPreferenceText,
  writePreference,
} from "@elvis8899/kit-angular";
import { TranslateService, type TranslationObject } from "@ngx-translate/core";
import { filter } from "rxjs";
import { injectCurrentLocale } from "./currentLocale";

const log = new Logger("I18nService");
const languageKey = "language";

/** A language's texts in two parts, each loaded once: what the app starts
 * with, and what its pages say, loaded with them (`loadPages`). */
export interface LanguageTexts {
  /** The login, the layout: `() => ptBR` for what's in the bundle, or a
   * chunk, `() => import("./en-US").then((m) => m.enUS)`. */
  core: () => TranslationObject | Promise<TranslationObject>;
  pages?: () => TranslationObject | Promise<TranslationObject>;
}

/** The app's languages (`provideLanguages`). */
export interface LanguageOptions {
  /** Each language's texts by its code ("pt-BR"), in the order a menu lists
   * them. */
  texts: Readonly<Record<string, LanguageTexts>>;
  /** The language until a person picks another: one whose core is in the
   * bundle, as it's also what the app starts in when the saved one can't
   * load. */
  fallback: string;
  /** The tab's title where a route has none: the app's name. */
  appTitle: TextKey;
  /**
   * The route titles (`data: { title }`) that aren't texts, each with what
   * it reads: `() => { const school = inject(School); return { "@school":
   * () => school.name() }; }`. Run in an injection context, followed as its
   * signals change, and the app's title while blank.
   */
  titles?: () => Readonly<Record<string, () => string | null | undefined>>;
}

const LANGUAGE_OPTIONS = new InjectionToken<LanguageOptions>(
  "The app's languages: provideLanguages(…)",
);

/** Gives `I18nService` the app's languages: in the app's config and in its
 * specs' setup. */
export const provideLanguages = (
  options: LanguageOptions,
): EnvironmentProviders =>
  makeEnvironmentProviders([{ provide: LANGUAGE_OPTIONS, useValue: options }]);

/**
 * The language the app is in: the one saved in this browser or the app's
 * own, its texts loaded before it's used, so no screen ever shows a key.
 * It keeps `<html lang>` and the tab's title, the open routes' titles in
 * the language (`data: { title }`, a text's key, joined by " | ").
 *
 * The app waits for `ready` before its first page (an app initializer), and
 * the layout's route for the pages' texts (`resolve: { texts: () =>
 * inject(I18nService).loadPages() }`).
 */
@Injectable({ providedIn: "root" })
export class I18nService {
  private readonly _translate = inject(TranslateService);
  private readonly _router = inject(Router);
  private readonly _document = inject(DOCUMENT);
  private readonly _options = inject(LANGUAGE_OPTIONS);
  private readonly _titles = this._options.titles?.() ?? {};

  // "pt-BR/core" → its load, so each part is loaded once
  private readonly _loads = new Map<string, Promise<void>>();
  private _pagesNeeded = false;
  // The latest change, so an earlier one that loads slower doesn't win
  private _change = 0;

  /** The languages to choose from. */
  readonly languages: readonly string[] = Object.keys(this._options.texts);

  /** Settles once the first language's core texts are in use. */
  readonly ready: Promise<void> = this._start();

  private readonly _locale = injectCurrentLocale();
  private readonly _navigated = toSignal(
    this._router.events.pipe(filter((event) => event instanceof NavigationEnd)),
  );
  private readonly _title = computed(() => {
    // Read again after each navigation and in each language
    this._navigated();
    this._locale();
    const titles = new Set(
      this._titlesOf(this._router.routerState.root).map((title) =>
        title in this._titles
          ? this._titles[title]() || this._text(this._options.appTitle)
          : this._text(title),
      ),
    );
    return titles.size
      ? [...titles].join(" | ")
      : this._text(this._options.appTitle);
  });

  constructor() {
    effect(() => {
      this._document.title = this._title();
    });
    effect(() => {
      const locale = this._locale();
      if (locale) this._document.documentElement.lang = locale;
    });
  }

  /** The language in use, or the app's own before one is. */
  get language(): string {
    return this._translate.getCurrentLang() ?? this._options.fallback;
  }

  /** Uses a language once its texts are loaded, and remembers it in this
   * browser: the nearest the app has ("pt-PT" takes "pt-BR"), else the app's
   * own. Rejected, the language as it was, when its texts can't load. */
  async setLanguage(language: string): Promise<void> {
    const nearest = this._nearest(language);
    if (await this._use(nearest)) writePreference(languageKey, nearest);
  }

  /** Loads the pages' texts, in the language in use, once it's the one this
   * browser saved, and from then on in each one picked. */
  async loadPages(): Promise<void> {
    this._pagesNeeded = true;
    await this.ready;
    return this._load(this.language, "pages");
  }

  private async _start(): Promise<void> {
    const { fallback } = this._options;
    const saved = readPreferenceText(languageKey);
    const first = saved ? this._nearest(saved) : fallback;
    try {
      await this._use(first);
    } catch (error) {
      // A chunk that didn't come (no connection, a new deploy) doesn't keep
      // the app from opening; the choice stays for the next visit
      log.error(`The texts of ${first} didn't load`, error);
      await this._use(fallback);
    }
  }

  private _nearest(language: string): string {
    const [base] = language.split("-");
    return (
      this.languages.find((code) => code === language) ??
      this.languages.find((code) => code.split("-")[0] === base) ??
      this._options.fallback
    );
  }

  // Whether it's the one in use: not when another was picked meanwhile
  private async _use(language: string): Promise<boolean> {
    const change = ++this._change;
    // Both at once; each merges into the language's texts
    await Promise.all([
      this._load(language, "core"),
      this._pagesNeeded ? this._load(language, "pages") : undefined,
    ]);
    if (change !== this._change) return false;
    log.debug(`Language set to ${language}`);
    this._translate.use(language);
    return true;
  }

  private _load(language: string, part: keyof LanguageTexts): Promise<void> {
    const key = `${language}/${part}`;
    const load = async () => {
      const texts = await this._options.texts[language][part]?.();
      if (texts) this._translate.setTranslation(language, texts, true);
    };
    const loading =
      this._loads.get(key) ??
      load().catch((error: unknown) => {
        // Asked for again next time
        this._loads.delete(key);
        throw error;
      });
    this._loads.set(key, loading);
    return loading;
  }

  // The open routes' titles, the outermost first
  private _titlesOf(route: ActivatedRoute): string[] {
    const title: unknown = route.snapshot.data["title"];
    return [
      ...(typeof title === "string" && title ? [title] : []),
      ...(route.firstChild ? this._titlesOf(route.firstChild) : []),
    ];
  }

  private _text(key: string): string {
    return this._translate.instant(key) as string;
  }
}
