import { inject } from "@angular/core";
import { AppSession } from "@app/services/appSession.service";
import { CredentialsService } from "@app/services/credentials.service";
import { t } from "@app/shared/i18n/translations/translationKey";
import { authInterceptor, errorInterceptor } from "@elvis8899/kit-angular";
import { environment } from "@env/environment";
import { TranslateService } from "@ngx-translate/core";

/**
 * The kit's interceptors with this app's session and texts: the token and
 * the language (the default one before one is in use); the session's
 * recovery (`AppSession`: a refresh, the login page when the session ends,
 * home when a changed access no longer opens a page), a lost refresh tried
 * again (the API takes the token it just replaced for a minute); an API
 * error's text translated from its code (`errors.<code>`), or the API's own
 * when there's no translation.
 */
export const apiInterceptors = [
  authInterceptor({
    accessToken: () => inject(CredentialsService).credentials?.accessToken,
    language: () =>
      inject(TranslateService).getCurrentLang() ?? environment.defaultLanguage,
  }),
  errorInterceptor({
    session: AppSession,
    retryRefresh: true,
    errorOf: (body) => {
      if (typeof body.code !== "string") return body;
      const key = `errors.${body.code}`;
      const translated = inject(TranslateService).instant(key);
      return translated === key ? body : { ...body, message: translated };
    },
    unknownError: () =>
      new Error(inject(TranslateService).instant(t("errors.unknown"))),
  }),
];
