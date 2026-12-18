// The app's text keys, for the kit's pieces that take one
import type { TranslationKey } from "@app/shared/i18n/translations/translationKey";

declare module "@elvis8899/kit-angular/i18n" {
  interface TextRegister {
    key: TranslationKey;
  }
}
