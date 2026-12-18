import { DOCUMENT } from "@angular/common";
import {
  computed,
  inject,
  Injectable,
  InjectionToken,
  signal,
} from "@angular/core";
import { readPreference, writePreference } from "../utils/preference";

export type ColorScheme = "light" | "dark";
/** The user's choice: follow the system, or a fixed scheme. */
export type ThemePreference = "auto" | ColorScheme;

export const themePreferences: ThemePreference[] = ["auto", "light", "dark"];

const colorSchemeKey = "colorScheme";

/** The choice until the user makes one: the system's, unless the app
 * provides another (`{ provide: DEFAULT_THEME, useValue: "light" }`). */
export const DEFAULT_THEME = new InjectionToken<ThemePreference>(
  "DEFAULT_THEME",
  { providedIn: "root", factory: () => "auto" },
);

/**
 * Light or dark scheme: the system's or the one the user picks, which is
 * remembered in localStorage and set on <html> as its `color-scheme`.
 * `colorScheme` is the scheme in effect, for what can't follow CSS by itself
 * (a chart, a canvas). Injected as the app starts, so the first page is
 * already in it.
 */
@Injectable({
  providedIn: "root",
})
export class ThemeService {
  private readonly _document = inject(DOCUMENT);
  private readonly _systemDark = this._document.defaultView?.matchMedia?.(
    "(prefers-color-scheme: dark)",
  );
  private readonly _systemScheme = signal<ColorScheme>(
    this._systemColorScheme(),
  );

  private readonly _preference = signal<ThemePreference>(
    readPreference(colorSchemeKey, themePreferences, inject(DEFAULT_THEME)),
  );
  readonly preference = this._preference.asReadonly();
  readonly colorScheme = computed<ColorScheme>(() => {
    const preference = this._preference();
    return preference === "auto" ? this._systemScheme() : preference;
  });

  constructor() {
    this._apply(this._preference());
    this._systemDark?.addEventListener("change", () =>
      this._systemScheme.set(this._systemColorScheme()),
    );
  }

  setPreference(preference: ThemePreference): void {
    this._preference.set(preference);
    this._apply(preference);
    writePreference(colorSchemeKey, preference);
  }

  private _apply(preference: ThemePreference): void {
    this._document.documentElement.style.colorScheme =
      preference === "auto" ? "light dark" : preference;
  }

  private _systemColorScheme(): ColorScheme {
    return this._systemDark?.matches ? "dark" : "light";
  }
}
