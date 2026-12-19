# @elvis8899/kit-angular

## 0.9.0

### Minor Changes

- 58a50a2: A style for a screen's filters, the same on every screen: `@use "@elvis8899/kit-angular/styles/filters"` in the app's global styles, then `<div class="filters">` with `.filter-pair`, `.filter-line` and `.filter-actions` (README, "Styles"). An entry of its own: an app that doesn't load it keeps its `.filters` as they are, and one that does drops its own.
- 0592168: `NotificationService.successWithAction(key, action, params?)`: a success with what may come next ("Saved": "See it"), which stays as an error does, emits once its action is picked and closes when unsubscribed from. The styles keep it above a phone's `.save-row` (`--save-row-height`, 72px): an app with a rule of its own for that drops it.

### Patch Changes

- 0b1acae: The confirm dialog's buttons have a gap between them where they stack, on a phone with long labels.
- Updated dependencies [2db24e6]
  - @elvis8899/kit-routes@0.9.0

## 0.8.0

### Patch Changes

- @elvis8899/kit-routes@0.8.0

## 0.7.0

### Minor Changes

- c8a60da: Charts, in an entry of their own, `@elvis8899/kit-angular/charts` (the README's "Charts"): `app-chart`, `ChartData`, `chartSheet`, `loadCharts`, and `CHART_PALETTE` for an app's own colours. ECharts is an optional peer (`echarts`, `^6.1.0`) that an app that imports the entry installs, and it loads with the first chart shown. A screen reader gets the figures as a table, which is also what's shown when ECharts can't load. Printed, a chart is drawn anew in the light colours, its series named.

  - `KitTexts.chart` (`pickOne`, `category`, `notes`) is optional: an app with no charts changes nothing;
  - `BrowserLogin.accountId` is a signal of the login's account, which the series chosen are remembered by;
  - kit-angular-testing: `chartTesting`, in an entry of its own, `@elvis8899/kit-angular-testing/charts`.

- 1d4a553: Saving, printing and Excel files, two new entries that nothing in the first bundle needs (the README's "Files and printing"):

  - `@elvis8899/kit-angular/files`: `saveFile`, `openFile`, `printDocument`, `drawnPrintDocument`, `printAs`, `escapeHtml`. No peer of its own;
  - `@elvis8899/kit-angular/xlsx`, with the optional peer `fflate` (`^0.8.2`), which an app that imports it installs: `saveSheets`, `sheetOf`, `dayCell`, `momentCell`, `writeXlsx`, `readXlsx`. What starts with `=`, `+`, `-` or `@` stays text;
  - `/i18n`: `dayFormat` and `momentFormat`, the `date` pipe's days and moments for text built in TypeScript;
  - kit-angular-testing: `catchSavedFiles`, the files a spec's screens saved.

- 0ff4e4f: The app's language is the kit's: `I18nService` and `provideLanguages({ texts, fallback, appTitle, notLoaded, titles })`, in `/i18n` (the README's "Languages"). It loads each language's texts before using it, in two parts, remembers the choice, and keeps `<html lang>` and the tab's title.

  An app that deletes its own service: gives the languages' loaders to `provideLanguages`, in its config and its specs' setup, and imports this one in its place. `languages` is an array where `supportedLanguages` was a signal, and there's no `init`, `setTitle` nor `setLanguage("")`. The language is saved only once the person picks one. `notLoaded` is a text of the app's: what's said when a language picked can't load ("Reload the page to use this language"), where `setLanguage` was rejected.

- 0ff4e4f: The messages at the bottom of the screen are the kit's: `NotificationService`, in an entry of its own, `@elvis8899/kit-angular/notifications`, and `provideNotifications()` in place of the two lines that gave the app's own as `Notifier` and `ErrorNotifier`. Material's snackbar loads by itself, outside the first bundle, and where it can't a plain bar shows the messages in its place; an error waits for the person's next touch, click or key and then 8 seconds; a persistent message comes back after the others.

  An app that deletes its own service imports this one in its place: `success`, `error`, `errorMessage`, `persistent` and `ready` are as they were. A spec that reads the snackbar awaits `ready`.

### Patch Changes

- 50ba7e3: In Safari before 26.2, Back over a changed dialog or page stays at its address: `provideUnsavedChanges` held it, but the address kept the previous page's.
- 8b1e43b: `BusyDirective` (`button[appBusy]`) is an entry of its own, `@elvis8899/kit-angular/busy`, still exported by `/material`. A dialog or a page in the first bundle imports it from there, and the menus, hints and progress bar of `/material` stay out of it. An app that kept its own copy for that deletes it.
- 837dcfe: `BrowserLogin` takes `homePage`, where it loads the app anew instead of the page that logs out: "/" when left out. An app whose "/" isn't the first page of who's logged in gives its own (`super({ …, homePage: "/home" })`).
- bacbf3a: `BrowserLogin` never loads the app anew at the page that logs out. A tab there, logging out while another person logged in on another tab, loaded `/logout` again with that person's login and logged them out. It now opens the app's first page instead. An app whose page has another address gives it as `logoutPage` ("/logout" when left out); one whose own `LOAD_APP` did this deletes it.

  The page itself should go to the login in its own place in the history (`replaceUrl: true`), and nowhere when `end()` answers false.

- 9ce8d08: `/dialogs` exports `OpenDialogs`, what `provideUnsavedChanges` knows of the open dialogs and layers, for what leaves the screen by the app's own doing (a notification tapped): `isChanged(ref)`, `isSaving(ref)` and `closeLayer()`, which closes the app's `layers` too.
- ba7dc69: `KitTexts.searchSelect` is optional: an app without `app-search-select` and `app-person-select` leaves it out. They throw without it.
- 2449c23: The search of `app-search-select` and `app-person-select` has 16 px letters on a touch screen, so an iPhone no longer zooms in on it.
- a08622b: `provideUnsavedChanges` is in an entry of its own too, `@elvis8899/kit-angular/unsaved-changes`, which loads the question and Material's dialog after the first page. Until they load, and in a tab where they can't, the browser's own `confirm()` asks in the same words. An app whose first bundle opens no dialog imports it from there and adopts it for 1 kB instead of 180; `/dialogs`' stays as it is, for the others and for what reads `MAT_DIALOG_DEFAULT_OPTIONS`.
- @elvis8899/kit-routes@0.7.0

## 0.6.1

### Patch Changes

- 9b16be9: The progress bars of `*appLoaded` (`app-load-state`) and `app-customized-table` have a name for screen readers: `KitTexts.loading`, "Loading". It's optional, so an app that doesn't give it yet compiles as before, its bars without a name. An app that kept its own copies of these for the name gives the key and deletes them.
- bca77a0: A route's body that may be left out works on both sides:

  - kit-server: `body: Named.optional()` (or `.prefault(…)`, `.default(…)`) no longer stops the API from starting; the document refers to `Named`, and says the body isn't required, as it now does for a contract that is itself optional;
  - kit-routes: `RouteRequest`'s `body` is optional then, so kit-angular's `ApiService` takes the call with no request, `api.post("items/renames")`, as `e2eClient` did.

## 0.6.0

### Minor Changes

- 570da6f: `BrowserLogin`: one module for this browser's login, which every app copied (the stored credentials, the refresh shared by the tab's requests and by its tabs, the token already replaced). It also fixes what the copies got wrong:

  - with two tabs open, when one person logged out and another logged in, the first person's tab took the new login and went on with the old screens (or ended it). Now a tab whose login ended or became another account's loads the app anew, and never uses or ends the other's. The same account logging in again keeps every tab's screens;
  - whatever ends or replaces a login (logging out, an expired session, a link, another login) runs the same clean-up, `onEnd`: a push subscription, what a service keeps of the person's;
  - a token replaced while a request was on its way isn't refreshed a second time (the request goes again with the stored one, for any app);
  - a refresh answered after the person logged out no longer brings the login back.

  What an app changes (its README section, "This browser's login"):

  - its credentials service extends `BrowserLogin<Credentials>`, with `read`, `accountOf` and `refresh` (the request its authentication service made) given to `super`, and drops its own storage, signal, `storage` listener and lock. `setCredentials(login)` becomes `enter(login)` (an Observable of the login, or of nothing when the app loads anew: `switchMap`, not `map`), `clearCredentials()` and `setCredentials()` `end()`, the authentication service's `refresh` the login's. The storage key stays `credentials` and the lock `auth-refresh`, so open tabs of the old version go on working. A login without a refresh token is no longer read, and there's no "remember" variant in `sessionStorage`: tabs with their own copy of a single-use token end each other's sessions;
  - **`SessionRecovery` (breaking)**: `refresh()` and `end()` give way to `login` (the credentials service) and `goToLogin()` (the navigation alone); `end()` is now the kit's, which forgets the login and calls it. `loginAgain`, `renewals`, `accessChangedCode` and `lostAccess` are as before;
  - an app's own interceptor for replaced tokens goes;
  - its socket client calls `credentials.refresh(tokenOfTheHandshake)` on a refused handshake, `credentials.refresh()` when the API closed the socket, and `session.end()` when the API refused it;
  - its test setup provides `{ provide: LOAD_APP, useValue: () => undefined }`.

- bf9c922: The dialogs' pieces, in `@elvis8899/kit-angular/dialogs` (the README's "Dialogs"): `StronglyTypedDialog`, `TypedDialog` and `opener` with what it answers (`saved`, `valueOr`, `valueOrNull`, `closed`), `ConfirmDialog` (with `details`, its dismiss saying Back), and the changes not saved: `provideUnsavedChanges({ layers })`, which asks before a click outside, Escape or Back drops what was changed in a dialog or on a page, with the `unsavedChangesGuard` and `HasUnsavedChanges` the routes use. kit-angular-testing has `rowActionNames` and `clickRowAction` for `app-row-actions`.

  An app deletes its copies, gives `KitTexts.unsavedChanges` its texts and puts `provideUnsavedChanges()` in its config, naming its own layers that close on Escape. To leave without asking once the login ended, it provides `{ provide: BrowserLogin, useExisting: CredentialsService }`. `.destructive` in an app's theme is needed only for its own buttons.

- cb18354: `injectScreenData`, a screen's data as the apps copied it: undefined while it loads, null when it failed, then the value, loaded again as what it watches changes, on `reload()` and after a write that subscribes with `changed(message)`; with `params`, `keep`, `quiet` and `debounce`. With it `injectReloads`, `afterChange` and `loadedTogether`.

  An app deletes its `screenData` and `loading` utilities, registers its change (`ApiRegister`'s `change`, the contracts' `ResourceChange`) and provides `{ provide: LiveChanges, useExisting: LiveUpdatesService }` and `{ provide: Notifier, useExisting: NotificationService }`, in its config and its specs' setup. A watch narrowed by one of the change's fields (`{ resource, key }`, `{ resource, section }`) stays as written. `CHANGE_SETTLE_MS` has its half second by itself: only the specs' setup provides it, 0.

- edb6c76: The screen pieces every app copied are the kit's, with the selectors and inputs they had (the README's "Screen pieces", and "Styles" for the CSS variables they read):

  - in `@elvis8899/kit-angular/material`: `app-page-header` (with `titleParams`, the ⓘ `hint` and the actions `appPageMore` folds into a ⋮ menu on a phone), `*appLoaded` and `app-load-state`, `app-row-actions`, `app-dialog-actions` (`closeOnly`, and open while `busy`), `[appHint]`, `app-info-hint` and `app-theme-toggle`;
  - in `@elvis8899/kit-angular/table`: `app-customized-table`;
  - in `@elvis8899/kit-angular/forms`: `app-form-card` and `app-suggestions`;
  - in the main entry: `PaginatedDataSource`, `pageQuery` and the page requests' types, `ThemeService` with `DEFAULT_THEME` (the choice until the user makes one), `matching`, `[appSelectOnFocus]`, `[appScrollArea]`, `readPreference`, `readPreferenceText` and `writePreference`;
  - in kit-angular-testing: `screenSizeTesting()` (a phone or a desk for `injectIsSmallScreen`) and `blockStorage()`.

  An app deletes its copies and imports these, after `provideKitTexts` (the `i18n` entry). What differs from the copies: an `appPageMore` button hides itself, so the app's `.page-header-folded .page-more` style and both classes go; `ThemeService` stores every choice, the system's included, and sets `light dark` on `<html>` for it. `@angular/forms` is a new optional peer (Material's own), and `@angular/cdk` a peer of kit-angular-testing.

- 8a91da9: The tables of figures, the search fields and the numbers are the kit's (the README's "Report tables", "Screen pieces" and "Numbers"):

  - in `@elvis8899/kit-angular/table`: `app-report-table` with `ReportColumn`, `ReportTotals`, `summedTotals` and `appReportCell`, and `[appStackable]`, a phone's table as cards;
  - in `@elvis8899/kit-angular/forms`: `app-search-field` (`[(text)]` or `[control]`), `app-search-select`, `app-person-select` and `injectShowFirstInvalid`;
  - in `@elvis8899/kit-angular/i18n`: the `money`, `qty` and `volume` pipes, `MONEY_FORMAT`, `currencyFormat`, `unitFormat`, `qtyFormat`, `volumeFormat` and `injectNumberFormat`;
  - `matchesWords` in the main entry, and `@elvis8899/kit-angular/styles`, the Sass of `.data-table`, `.table-scroll` and `.scroll-fade`.

  An app deletes its copies, provides `MONEY_FORMAT` in its config and its specs' setup, gives `KitTexts` its `scrollableTable` and `searchSelect` texts, and puts `@use "@elvis8899/kit-angular/styles"` in its `styles.scss` in place of its own rules for those classes.

- 65446ab: `@elvis8899/kit-angular/i18n`, a new entry: how an app gives the kit its texts. `TextRegister` (the main entry's, beside `ApiRegister`) takes the app's translation keys by declaration merging, so every input of the kit's that takes a text is typed by them, and `provideKitTexts({ … })` the keys of the few the kit's pieces show by themselves; a missing one doesn't compile. With it, what the apps copied: `PluralParser` and `provideTranslations()`, `injectCurrentLocale()` (which no longer registers pt-BR's formats: the app does, `registerLocaleData(localePt, "pt-BR")`, and its specs' setup), and, in `@elvis8899/kit-angular/paginator`, `TranslatedPaginatorIntl`.

  `@ngx-translate/core` (18) is a new optional peer, which every entry but the main one needs.

### Patch Changes

- 354ba8e: A refresh lost on the way no longer ends the session. After a 401, `errorInterceptor` took any failure of the session's refresh as an ended session, so with no connection, a proxy's 502 or a 500 the app asked for a login again (`loginAgain`) or went to the login page (`end`) while the session was still valid. It does so now only when the API refused the refresh: a 401, or another 4xx with its JSON. After any other failure (no answer, a proxy's page, a 5xx even with a code, a 408 or 429) the login stays, the request fails with the refresh's error (`unknownError()`, or the API's) instead of its own 401, and the next request refreshes again. A login another tab ended still ends the session.

  `isApiRefusal(error)` is false for the API's own failures: kit-server's 500 for a database error has a code (`unknown`) and passed for a refusal, which ended the session in a live-updates client that refreshes.

  An app that has its own `isApiRefusal` takes the kit's, since the copies have the same fault.

- a123ed1: A reload no longer gets the answer of a read sent before the change it's for. `authInterceptor` shared a read with any other of the same URL while it was in flight, so two parts of a page reloading after a change joined the slow read of the page's opening, and both kept the old data until the next change. A read is now shared only within 250 ms of being sent (`sharedReadMs`), as the parts of a page ask when it opens, and never once a write answered or failed. The parts that reload together still send one request between them.

  It costs a request when a part asks for what another asked for more than 250 ms before, still in flight. An app changes nothing: its reloads after a live update wait 500 ms (`changeSettleMs`). One that reloads at once on a live update may call the new `ReadsInFlight.written()` first.

- @elvis8899/kit-routes@0.6.0

## 0.5.0

### Minor Changes

- 77cf4f1: `isApiRefusal(error)`: whether an error is the API's refusal as the error interceptor passes it on (its body, with a `code`), unlike a request that never reached it, after which the session may go on. A live-updates client that refreshes before connecting again ends the session only on the API's refusal: `if (isApiRefusal(error)) session.end()`. The apps' copies (`liveUpdates.service.ts`' private `isApiRefusal`, in the seed, Grupo Terra and Quintal) go for it.

### Patch Changes

- 77cf4f1: Docs:

  - The reads in flight are kept per injector since 0.4.0, so a spec that builds the app's providers (an `appConfig` spec) and ends with `HttpTestingController.verify()` sees the reads its startup sent, and expects or flushes them first. The 0.4.0 note that said an app changes nothing is corrected.
  - An app's `renewals` override is typed `SessionRecovery["renewals"]`, so its keys are still checked against the app's error codes (the README's example).

- Updated dependencies [77cf4f1]
  - @elvis8899/kit-routes@0.5.0

## 0.4.0

### Minor Changes

- 4830ee9: `ApiService.downloadPost(path, request, options?)`: a POST `content` route's bytes as a `Blob`, made from what the call sends (its `body` or `upload`, with its `params` and `query`), typed by the route like every other call: a document's preview no longer needs `HttpClient`. `download(path, …)` stays GET's, unchanged. `ContentPathOf` takes the method first, `GET` by default (`ContentPathOf<"POST">`); code that passed it a route map (`ContentPathOf<Routes>`) passes `ContentPathOf<"GET", Routes>`.

  `authInterceptor` shares only reads (GET) in flight: two writes to the same path both go, each getting its own answer, where the second used to get the first's and never reach the API (one save at a time per screen is `injectSaving`'s). The reads in flight are kept per injector (`ReadsInFlight`, provided in root), no longer in a module-level map that every app and spec shared. A screen that relied on a double click sending one write saves through `injectSaving`, which already sends one at a time. And a spec that builds the app's providers in its own injector (an `appConfig` spec) and ends with `HttpTestingController.verify()` now sees the reads the app's startup sent there, which the module-level map used to hide: it expects or flushes them first (corrected in 0.5.0: this note first said an app changes nothing).

  An app with its own POST download (a service on `HttpClient`, with a lint override letting it import it) deletes it, its spec and the override, and calls `api.downloadPost(path, { body })`; its screens' specs answer the route through `apiTesting()`.

- 29e3a63: `errorInterceptor` recovers the session in one order the kit owns, and asks the app's `SessionRecovery` at each step, so an app with a re-login dialog, a password to change or access versions no longer copies the interceptor (Grupo Terra's own, which it replaces). `SessionRecovery` is an abstract class the app extends in an injectable and names as the interceptor's `session`: `refresh()` and `end()`, the two every app answers, and, each optional with a default that keeps the session's end:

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

- 0f7f99e: How a client names a route, by its method and path, is kit-routes' (README, "Addressing"), for both tiers: `RouteMap`, `PathOf<M, Routes, Content?>` (the JSON routes' paths with a method; `true` keeps those answering a file's bytes, for a refusal), `ContentPathOf<M, Routes>`, `RouteAt<M, P, Routes>`, `IsContent<R>` and `CallRequestOf<R, FileT>` (a route's request, an upload's file as the client holds one). kit-angular's `PathOf`, `ContentPathOf`, `RouteAt` and `CallRequest` are now those, over the registered routes by default: nothing changes for an app.

  `@elvis8899/kit-server/testing` gains `e2eClient(tables, http, { prefix })`, the typed client an app's e2e specs call its routes with, from Grupo Terra's `e2eApi.ts`: `api.get | post | put | delete(path, request?, { headers }?)` name a route as `ApiService` does, expect its status (201, 204 or 200) and answer its body read with the route's contract; `api.download` and `api.downloadPost` answer a `content` route's bytes (`FileAnswer`: `type`, `disposition?`, `bytes`); `refusal.*` make the same calls expecting a refusal (`Refusal`: `status`, `code?`, `details?`), its code typed by the route's `errors`. It takes the HTTP agent as a shape (`E2eAgent`, which supertest's `request(server)` fits), so `/testing` still imports no test runner and no agent. Like `ApiService`, it leaves out a query parameter that is null or blank, besides undefined, and sends a `Date` as its ISO text; an upload's file is `{ name, bytes }`.

  To migrate an app's e2e specs:

  - `test/util/e2eApp.ts`: `const http = () => request(app.server)`, and the app's value spreads `...e2eClient(apiRouteTables, http, { prefix: apiPrefix })` beside `http` (its interface `extends E2eClient<ApiRoutes>`).
  - Grupo Terra: delete `test/util/e2eApi.ts` (its types and its client) and import `E2eClient` instead of `E2eApi`/`E2eRefusal`; the calls stay as they are (`e2e.api.*`, `e2e.refusal.*`, `e2e.api.download`). `Refusal.code` is now typed by its route, which `toEqual` doesn't check: a spec comparing `refusal.code` with `===` against a code its route doesn't list no longer compiles, and should list it in the route or expect what the route answers. A spec sending a blank query parameter to test the API's reading of it goes through `e2e.http()`. `UploadFile`, `FileAnswer`, `CallOptions` and `Refusal` come from `@elvis8899/kit-server/testing`.
  - Quintal Mágico and others on `e2e.http()` with `bodyOf(Contract, …)`: adopt it spec by spec, `await e2e.api.get("albums/:id", { params: { id } })` for `bodyOf(Album, e2e.http().get(url))`, `e2e.refusal.*` for a status and code; keep `e2e.http()` for a body the contract refuses, a raw body and paths outside the contracts.

- c53f4a8: Move every kit package to 0.4.0 together, in every `package.json` that lists one (the backend's, the frontend's and the contracts package's), in one commit, then check `bun pm ls --all` shows one kit-routes: a kit-server 0.4 beside contracts still on kit-routes 0.3 installs two copies of its named contracts' registry, and Swagger's `$ref`s point nowhere. An app on an older version applies every release's migration on the way, 0.3.1's plugin majors included (`@fastify/rate-limit` 11, `@fastify/swagger-ui` 6): the steps are in the repository's `packages/README.md`, "Upgrading an app".

  kit-angular's peer on kit-routes, and kit-angular-testing's on kit-angular and kit-routes, are `^0.4.0`, no longer `>=0.1.0 <1.0.0`: 0.4.0 imports types only kit-routes 0.4.0 has, which with `skipLibCheck` an older one would have turned into `any` without an error. Each later minor moves them with it (`^0.5.0`), so the installer warns until the kit packages match.

## 0.3.1

No changes in this release.

## 0.3.0

## 0.2.1

## 0.2.0

### Minor Changes

- 1e1ff97: `@elvis8899/kit-angular`, new: the Angular client for kit-routes' route tables. `ApiService` calls a route by its method and path (`api.put("books/:id", { params, body })`, `api.download`, multipart uploads), typed from the routes an app registers by declaration merging (`ApiRegister`), and answers an `ApiCall` whose type carries its route's error codes, which `detailsOf` reads. With it: `authInterceptor` and `errorInterceptor` (token, language, shared requests in flight, lost reads tried again, refresh and retry, the session's end, the error's text), `injectSaving` with `ErrorNotifier`, `orNull`, `isChangedMeanwhile`, `inLanguage`, `Logger`, the `appAuthSrc`, `matCellDef` typing and `appTemplateContext` directives, `objectUrlOf`, `injectIsSmallScreen`, `injectListLimit`, `offered`, `startFrom`, `pastedRows`, `ExplicitRouteReuseStrategy`, and `appBusy` in `@elvis8899/kit-angular/material`.
