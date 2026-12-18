import { inject, Signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { TranslateService } from "@ngx-translate/core";
import { map, startWith } from "rxjs";

/**
 * The selected language as a locale for Angular's pipes (`currency`, `date`),
 * following language changes: `price | currency: "BRL" : "symbol" : undefined
 * : locale()`. Undefined before a language is set, which uses the default.
 * The app registers each locale's data (`registerLocaleData`).
 */
export function injectCurrentLocale(): Signal<string | undefined> {
  const translate = inject(TranslateService);
  return toSignal(
    translate.onLangChange.pipe(
      map((event) => event.lang),
      startWith(translate.getCurrentLang()),
      map((lang) => lang || undefined),
    ),
    { requireSync: true },
  );
}
