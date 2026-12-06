---
"@elvis8899/kit-angular": minor
---

`errorInterceptor` recovers the session in one order the kit owns, and asks the app's `SessionRecovery` at each step, so an app with a re-login dialog, a password to change or access versions no longer copies the interceptor (Grupo Terra's own, which it replaces). `SessionRecovery` is an abstract class the app extends in an injectable and names as the interceptor's `session`: `refresh()` and `end()`, the two every app answers, and, each optional with a default that keeps the session's end:

- `loginAgain(request)`: after a refresh fails, a login over the page whose tokens the request goes again with (undefined ends the session; it gets the request, to skip logging out);
- `renewals`: coded refusals new tokens fix, by code (`"auth.passwordChangeRequired": () => dialog.ask()`), on the first try and on the request sent again after a refresh;
- `accessChangedCode` (`"auth.accessChanged"`, kit-server's sessions) and `lostAccess()`: after that 401's refresh, a guard's 403 on the request sent again goes home with the error `lostAccess` gives, still logged in. After any other 401, a guard's 403 still ends the session.

The options: `session`, `unknownError`; `language` and `fallbackLanguage`, the API's error in the screen's language (`inLanguage`) with nothing else to write; `errorOf` stays, for an app that makes its texts itself; `retryReads` as before; `isAuthRequest` by default now matches the API's own login and refresh exactly, `API_URL` + `/login` and `/refresh` (it matched any URL ending in `/login` or `/refresh`, so Grupo Terra's `PUT users/me/login` was taken for a login and an expired token there failed instead of refreshing): an app whose own interceptor anchored the match to its prefix (Grupo Terra's `/\/v1\/(login|refresh)$/`) drops its `isAuthRequest`; `retryRefresh` (off by default) tries a lost refresh again like a read, safe only with an API that takes the replaced refresh token for a while (kit-server's sessions' `refreshGraceMs`). `readRetries`, `restartRetries` and `retryDelayMs` stay exported, for specs that wait through the retries. `RenewedAccess` is what a refresh, a login or a renewal gives (`{ accessToken }`: what the request goes again with; kit-server's `SessionTokens` is the pair a login answers).

To migrate, an app moves its `refresh` and `endSession` options into a class, and names it:

```ts
@Injectable({ providedIn: "root" })
export class AppSession extends SessionRecovery {
  private readonly _credentials = inject(CredentialsService);
  private readonly _authentication = inject(AuthenticationService);
  private readonly _router = inject(Router);

  refresh() {
    return this._credentials.credentials?.refreshToken ? this._authentication.refresh() : null;
  }
  end() {
    this._credentials.setCredentials();
    void this._router.navigate(["/login"]);
  }
}

errorInterceptor({ session: AppSession, unknownError, language: () => inject(TranslateService).getCurrentLang(), fallbackLanguage: locales[0] });
```

An app whose `errorOf` was `inLanguage(body, [language, fallback])` passes `language` and `fallbackLanguage` instead. One with its own interceptor (re-login, password change, access changed) keeps its dialogs and answers them in its `SessionRecovery`; its interceptor's spec, through `HttpClient`, should pass unchanged.
