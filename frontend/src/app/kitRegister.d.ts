import type { TranslationKey } from "@app/shared/i18n/translations/translationKey";
import type { ApiRoutes, ResourceChange } from "@library/contracts";

// What the kit is typed by: the contracts' routes, which ApiService calls by
// method and path, the changes the API announces, and the texts' keys
declare module "@elvis8899/kit-angular" {
  interface ApiRegister {
    routes: ApiRoutes;
    change: ResourceChange;
  }
  interface TextRegister {
    key: TranslationKey;
  }
}
