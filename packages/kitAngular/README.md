# @elvis8899/kit-angular

The Angular side of [`@elvis8899/kit-routes`](../kitRoutes/README.md): `ApiService`, which calls an API's routes by their method and path, typed from the app's contracts, its interceptors, and the small building blocks the kit's apps share. It imports the routes as types only, so no Zod reaches the bundle. Built with ng-packagr (Angular Package Format, partial compilation), for Angular 22.

```bash
bun add @elvis8899/kit-angular @elvis8899/kit-routes
```

Peers: `@angular/core`, `@angular/common`, `@angular/router`, `@angular/cdk`, `rxjs` and `@elvis8899/kit-routes` (its types; the app's contracts depend on it and on `zod`), and, optional, `@ngx-translate/core` for every entry but the main one and `/files`, `@angular/material` with `@angular/forms` for those that draw, `fflate` for `/xlsx`, and `echarts` for `/charts`: an app that doesn't import an entry needn't install what only it uses.

| Entry              | What it has                                                                         |
| ------------------ | ----------------------------------------------------------------------------------- |
| (main)             | Calling the API, the login, a screen's data: neither Material nor the translations. |
| `/i18n`            | The app's texts and numbers.                                                        |
| `/busy`            | A button's spinner, for what's in the first bundle.                                 |
| `/material`        | The page's header, hints, menus, load states, buttons.                              |
| `/dialogs`         | Dialogs, confirmations, changes not saved.                                          |
| `/forms`           | Form cards and fields.                                                              |
| `/table`           | Tables.                                                                             |
| `/notifications`   | The messages at the bottom of the screen.                                           |
| `/paginator`       | The paginators' labels.                                                             |
| `/files`           | Saving, opening and printing: no peer of its own.                                   |
| `/xlsx`            | Excel files, written and read (`fflate`).                                           |
| `/charts`          | Charts (`echarts`).                                                                 |
| `/unsaved-changes` | `provideUnsavedChanges` with its dialogs outside the first bundle.                  |
| `/styles`          | Sass: the classes the tables are drawn with.                                        |

Each is a file of its own because the app's config imports some of them: what it imports is in the first page's bundle, the whole entry's Material with it. So the config takes only from the main one, `/i18n`, `/dialogs`, `/notifications` and `/paginator`, and a component in the first bundle its buttons' spinner from `/busy`.

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## The app's routes

The app's contracts export their routes by `"METHOD path"` (kit-routes' `ApiRoutesOf`). The app names them once, by declaration merging, in a `.d.ts` its tsconfig includes:

```ts
// src/app/kitRegister.d.ts
import type { ApiRoutes } from "@my-app/contracts";

declare module "@elvis8899/kit-angular" {
  interface ApiRegister {
    routes: ApiRoutes;
  }
}
```

Every `inject(ApiService)` is then typed by them, with nothing to pass around: the same merging kit-routes' `ErrorDetailsOf` uses. An app has one API; until it registers its routes, no path compiles.

## Calling the API

```ts
import { ApiService, detailsOf, injectSaving, Logger } from "@elvis8899/kit-angular";

const log = new Logger("EditBook");

export class EditBookComponent {
  private readonly _api = inject(ApiService);
  readonly saving = injectSaving(log);

  readonly books = toSignal(this._api.get("books", { query: { available: true, name: null } }));

  save(id: string, body: BookRequest) {
    const save = this._api.put("books/:id", { params: { id }, body });
    this.saving.run(
      save,
      () => this.saved.emit(),
      // A refusal the screen handles itself; the others show their message
      (error) => detailsOf(error, save, "book.titleTaken") !== null,
    );
  }
}
```

- `api.get | post | put | delete(path, request?, options?)`: the path is one of the routes', with `:params`; the request holds the route's `params`, `query`, `body` or `upload`, and may be left out when the route needs none. A query parameter left out, null or blank isn't sent (a screen's "no filter"), a `Date` goes as its ISO text. An `upload` is `{ ...its fields, file }`, sent as multipart (the fields, then the file). `options.headers` go with it (`{ noauth: "true" }` on login and refresh).
- The answer is an `ApiCall<T, Code>`: an Observable of the route's answer whose type carries the codes of its `errors`. `detailsOf(error, call, code)` takes only those, and gives the code's details as the contracts' `ErrorDetailsOf` types them; a call that may be either of two (a save that edits or creates) takes either's codes.
- `api.download(path, request)`: a GET `content` route's bytes, as a `Blob`; `api.downloadPost(path, request)` a POST one's, the bytes made from what it sends (its `body` or `upload`, a document's preview). Both take the route's `params`, `query` and `options` as the other calls do, so no screen needs `HttpClient` for a file.
- The routes are under `/v1` unless the app provides `API_URL`.

## Interceptors

```ts
provideHttpClient(
  withInterceptors([
    authInterceptor({
      accessToken: () => inject(CredentialsService).credentials?.accessToken,
      language: () => inject(TranslateService).getCurrentLang(),
    }),
    errorInterceptor({
      session: AppSession,
      language: () => inject(TranslateService).getCurrentLang(),
      fallbackLanguage: "pt-BR",
      unknownError: () => new Error(inject(TranslateService).instant("errors.unknown")),
    }),
  ]),
);

// What the error interceptor asks of the app's session; the kit decides when
@Injectable({ providedIn: "root" })
export class AppSession extends SessionRecovery {
  private readonly _router = inject(Router);
  private readonly _passwordChange = inject(PasswordChangeDialog);

  // The browser's login (below), which a 401 refreshes and `end()` forgets
  readonly login = inject(CredentialsService);

  // Typed as the kit's, so each key is still checked against the app's error codes
  override readonly renewals: SessionRecovery["renewals"] = {
    "auth.passwordChangeRequired": () => this._passwordChange.ask(),
  };

  goToLogin() {
    void this._router.navigate(["/login"]);
  }
}
```

Each option and each of the session's methods but `goToLogin` runs in the interceptor's injection context, so it can `inject`.

- `authInterceptor`: the token as `Authorization: Bearer`, the language (its first two letters) as `Accept-Language`, `Content-Language` and `lang`; a request with a `noauth` header goes as it is. A read (GET) of the same URL as one sent less than 250 ms ago (`sharedReadMs`) and still in flight shares it, so the parts of a page loading one record as it opens send one request. Asked for later, or once a write answered or failed, it goes again: a reload never gets a read sent before the change it's for, as long as the app waits longer than that after a live update before it reloads (the seed's `changeSettleMs`, 500). An app that reloads at once on a live update calls `inject(ReadsInFlight).written()` first. Writes always go (one at a time per screen is `injectSaving`'s), and the reads in flight are the injector's (`ReadsInFlight`), not the module's: a spec that builds the app's providers (an `appConfig` spec) and calls `HttpTestingController.verify()` sees the reads its startup sent in that injector, and expects or flushes them first.
- `errorInterceptor`: the API's refusals, recovered in one order the kit owns, the app's `SessionRecovery` (its `session`) answering each step:
  1. a read (GET) lost on the way is tried again: twice with no answer, up to five times on a proxy's 502/503/504 (`retryReads: false` turns it off). With `retryRefresh: true`, a refresh (the API's `refresh`) too: only with an API that takes the refresh token it just replaced again for a while (kit-server's sessions), as elsewhere a refresh it did receive, sent again, ends the session;
  2. a coded refusal in the session's `renewals` (`"auth.passwordChangeRequired": () => passwordDialog.ask()`): its tokens, and the request once more with them. Type the override as `SessionRecovery["renewals"]`, as above: a type of its own (or none, inferred from the object) would no longer check its keys against the app's error codes;
  3. a 401, for a token another request or tab replaced while this one was on its way: the request once more with the stored token, no refresh. For the login's own token: new tokens (the login's `refresh`), or when the API refuses the refresh `loginAgain(request)` (a login over the page, which keeps what the screen holds; it gets the request, to skip logging out), and the request once more with them. A refusal is a 401, or another 4xx with the API's JSON. Any other failure of the refresh (no connection, a proxy's page, a 5xx even with a code, a 408 or 429) keeps the login: neither `loginAgain` nor `end()` is called, the request fails with the refresh's error (`unknownError()`, or the API's), not with its own 401, and the next request refreshes again;
  4. the request sent again after a refresh isn't refreshed again: only a renewal its refusal asks for is answered; and after a 401 with the session's `accessChangedCode` (`"auth.accessChanged"`, kit-server's sessions), a guard's 403 calls `lostAccess()` (home, and the error the request fails with) instead of ending the session. After any other 401 a guard's 403 still ends it;
  5. what's left fails: a 401, or a 403 without a `code` (a guard's), ends the session (`end()`), but on login and refresh (`isAuthRequest`: by default the API's own, `API_URL` + `/login` and `/refresh` exactly, so a route like `users/me/login` refreshes as any other), whose callers decide; the caller gets the API's error with its `messages` in `language`, else `fallbackLanguage` (`inLanguage`), else as it came, or as `errorOf` makes it for an app that writes its texts itself (`errors.<code>`), and `unknownError()` for an answer that isn't the API's JSON.

  A session answers only `login` and `goToLogin`; the rest is optional, and left out keeps the session's end: no login again, no renewals, a guard's 403 always ending it. `readRetries`, `restartRetries` and `retryDelayMs` are the retries' numbers, for specs that wait through them.

## This browser's login

`BrowserLogin<L>` owns the stored login's life: one for every tab, in `localStorage`. The app extends it with how its login is read and refreshed, and adds what its screens ask of the account (roles, permissions):

```ts
@Injectable({ providedIn: "root" })
export class CredentialsService extends BrowserLogin<Credentials> {
  constructor() {
    super({
      // The stored JSON as this app's login, or null (another app's on the same address), which drops it
      read: (stored) => (isCredentials(stored) ? stored : null),
      accountOf: ({ user }) => user.id,
      // In the login's injection context
      refresh: (refreshToken) => inject(ApiService).post("refresh", { body: { refreshToken } }, { headers: { noauth: "true" } }),
      // key: "credentials" unless given
    });
    // What ends with a login, whichever way it ends
    const push = inject(SwPush, { optional: true });
    this.onEnd(() => (push?.isEnabled ? push.unsubscribe() : undefined));
  }

  allows = (rule: AccessRule) => allows(this.current()?.user.permissions ?? [], rule);
}

// A login's answer, a link's, or the new tokens of a changed password
login(request: LoginRequest) {
  return this._api.post("login", { body: request }).pipe(switchMap((login) => this._credentials.enter(login)));
}
```

- `current`: a signal, the login this tab works with, or null.
- `enter(login, page?)`: this browser's login is now this one, stored at once. It answers the login. Over another account's, what that one held ends first (two seconds at most), the app is loaded anew at `page` (else where the tab is) and it never answers: the screens, and the requests waiting to go again, are the other person's. So a link that logs someone in passes the page it opens, and navigates by itself only when answered.
- `end()`: none from now on. The app then goes to its login page, unless it answers false: another account logged in meanwhile in another tab, whose login stays, and this tab is loading anew. The interceptor ends a session through `SessionRecovery.end()`, which does both; so does a socket whose refresh the API refused.
- `onEnd(task)`: what ends with a login, run by the tab that ended or replaced it, on every path. Each service that keeps something of the person's says so itself (`login.onEnd(() => this._rights.set(undefined))`); what must end though no screen used it (a push subscription) goes in the app's login or an app initializer.
- `refresh(refused?)`: new tokens, one request at a time in this tab and among the tabs (the Web Locks API). Give it the access token the API refused, as the interceptor does and a socket should with the one its handshake sent: if it was replaced since, the stored login answers. Without it, the tokens are always new (the API said the access changed). `replaced(refused)` is that check alone.
- `update(change)`: changes what's stored of the same account.

The other tabs hear of it through the storage: the same account's tokens (a refresh, the person logging in again) reach them, their screens as they were; a login that ended or became another account's makes them load the app anew, so one person's screen never works with another's tokens. The page that logs out is never loaded again for this, as it would log the other person out: the app opens at its first page instead. It's `/logout`, or the address the app gives as `logoutPage`, and the first page is `/`, or its `homePage` ("/home", where `/` is a public site).

A spec can't load its page: give the app's test setup `{ provide: LOAD_APP, useValue: () => undefined }`, and a spec that checks it a `vi.fn()`. Two tabs are two injectors over the same storage, told with `window.dispatchEvent(new StorageEvent("storage", { key: "credentials" }))`.

## Texts

The kit has no texts of its own: every one is a key of the app's, read through ngx-translate. The app registers its keys once (as it does its routes), so each input that takes a text (`title`, `label`, `empty`…) takes only those, in its templates too, and gives the kit's pieces the few they show by themselves; a missing or misnamed one doesn't compile.

```ts
// src/app/kitRegister.d.ts; until it's there a TextKey is any string
import type { TranslationKey } from "@app/shared/i18n/translations/translationKey";

declare module "@elvis8899/kit-angular" {
  interface TextRegister {
    key: TranslationKey;
  }
}

// src/app/shared/i18n/kitTexts.ts, in the app's config and its specs' setup
export const kitTexts = provideKitTexts({
  noResults: "common.noResults",
  save: "common.save",
  // … the rest of KitTexts
});
```

| Export (`@elvis8899/kit-angular/i18n`)               |                                                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TextRegister`, `TextKey`, `TextParams` (main entry) | The app's keys, and what a text's placeholders take.                                                                                                    |
| `provideKitTexts(texts)`, `KitTexts`                 | The keys the kit's pieces show; `injectKitTexts()` reads them.                                                                                          |
| `provideTranslations()`                              | ngx-translate's service with `PluralParser`: `{{count}} {{count\|item\|itens}}` reads "1 item", "3 itens". Instead of `provideTranslateService()`.      |
| `injectCurrentLocale()`                              | The selected language as a locale for Angular's pipes, following it. The app registers each locale's data (`registerLocaleData`), its specs' setup too. |
| `TranslatedPaginatorIntl` (`…/paginator`)            | The paginators' labels: `{ provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl }`.                                                             |

### Languages

`I18nService` (`@elvis8899/kit-angular/i18n`) is the language the app is in: the one saved in this browser, or the app's own. Each language's texts are loaded before it's used, so no screen shows a key, in two parts: what the app starts with (the login, the layout), and what its pages say, loaded with them. The app names them once, in its config and its specs' setup:

```ts
provideLanguages({
  texts: {
    "pt-BR": { core: () => ptBR, pages: () => import("./pages.pt-BR").then((m) => m.ptBRPages) },
    "en-US": { core: () => import("./en-US").then((m) => m.enUS), pages: () => import("./pages.en-US").then((m) => m.enUSPages) },
  },
  fallback: "pt-BR", // its core in the bundle
  appTitle: "app.home",
  notLoaded: "app.languageNotLoaded", // "Reload the page to use this language"
});

// The app's config: the first page waits for the language
provideAppInitializer(() => inject(I18nService).ready);
// The layout's route: its pages wait for their texts
resolve: { texts: () => inject(I18nService).loadPages() },
```

- `setLanguage(language)`: the nearest one the app has ("en-GB" takes "en-US"), remembered in this browser; the last one picked wins, however slowly its texts load. `language` is the one in use, `languages` those to choose from. When a language picked can't load (no connection, a new deploy), the app stays in the one it was in, remembers the choice and says `notLoaded` through the app's `ErrorNotifier`: a browser never asks again for a chunk that failed, until the page reloads. A saved language that can't load leaves the app in its own.
- `<html lang>` and the tab's title follow it. The title is the open routes' (`data: { title: "users.title" }`), joined by " | ", or `appTitle`. One that isn't a text is named in `titles`: `titles: () => { const school = inject(SchoolService); return { "@school": () => school.name() }; }` gives a route with `title: "@school"` that name, following the signal, and `appTitle` while it's blank.

### Numbers

`{{ book.price | money }}`, `{{ line.qty | qty }}` (up to 3 decimals) and `{{ batch.volume | volume }}` ("1,235 m³"), from `@elvis8899/kit-angular/i18n`, in the screen's language and following it. The app says how it writes money, in its config and its specs' setup:

```ts
{ provide: MONEY_FORMAT, useValue: currencyFormat("BRL") } // R$ 1.234,50
{ provide: MONEY_FORMAT, useValue: unitFormat("Kz", 2) } // 1.234,50 Kz
```

A pipe of the app's own (a unit price to 4 decimals) or a text built in TypeScript writes with `injectNumberFormat(unitFormat("Kz", 2, 4))`, a function of the number.

### Days and moments

A day or a moment in text built in TypeScript (a sheet, a file's heading) is written as the `date` pipe does: `dayFormat(locale())(day)` gives "13/11/2026" for "2026-11-13" in pt-BR, `momentFormat(locale())(moment)` "13/11/2026 14:30".

## Notifications

`NotificationService` (`@elvis8899/kit-angular/notifications`) shows short messages in a Material snackbar, one at a time. `provideNotifications()`, in the app's config and its specs' setup, makes it where the kit's saves and loads show theirs (`Notifier`, `ErrorNotifier`).

- `success(key, params?)` goes by itself after 4 seconds. `error(key, params?)` and `errorMessage(text)` (the API's, already translated) stay until the person touches, clicks or types something, and 8 seconds more, or until they close it: an error that came while they looked away waits for them.
- `successWithAction(key, action, params?)` ("Saved": "See it") stays as an error does, so there's time to reach its button. It shows when subscribed to, emits once, when the action is picked, and closes when unsubscribed from: `.pipe(takeUntilDestroyed(this._destroyRef))` takes it away with the screen that offers it. On a phone it stands clear of a screen's `.save-row` (the app's class for a save bar that stays at the bottom), with the [styles](#styles).
- `persistent(key, action)` ("A new version is available": "Update") stays until its action is picked, which it emits once. Other messages show over it, and it comes back after them.

The snackbar loads as the service starts, in a chunk of its own (15 kB), and the newest message asked for before then shows once it has. When it can't load (no connection, a new deploy), a plain bar of the kit's shows the messages in its place, with their button and read by a screen reader, until the page reloads: a browser never asks again for a chunk that failed. A spec that reads the snackbar awaits `ready` first. Errors have the class `notification-error`, successes `notification-success` and those with an action `notification-action` too, for the app's theme to colour.

## Files and printing

From `@elvis8899/kit-angular/files`:

| Export                                        |                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `saveFile(blob, name)`                        | Hands the browser a file to save: one the API sent (`api.download`) or one made here.                                                                                                                                                                                                                    |
| `openFile(blob)`                              | Opens it in another tab, as the browser shows a PDF or an image.                                                                                                                                                                                                                                         |
| `printDocument(html)`                         | Prints a page of the app's own through a hidden frame, once its images loaded. Its text goes through `escapeHtml`. A PDF is the print window's "Save as PDF".                                                                                                                                            |
| `drawnPrintDocument(area, heading, options?)` | What a screen draws (a dashboard) as such a page: a light copy in the app's styles under a title, subtitle and who printed it, its `app-chart`s drawn anew for paper and a phone's cards tables again, without what `omitted` matches, with `styles` of its own and the sheet's `size` ("A4 landscape"). |

A drawing of the app's own made for the screen's theme or width says what paper gets in its place: `printAs(element, () => html)`.

The layouts that name a business document (an order, a label) are the app's.

### Excel

`@elvis8899/kit-angular/xlsx` writes and reads `.xlsx` with `fflate`, a few kB. Import it where a screen loads lazily, or with `await import(…)` in the button's handler; never from the app's config.

```ts
const columns: SheetColumn<Sale>[] = [
  { header: translate.instant("sales.day"), value: ({ day }) => dayCell(day, locale()) },
  { header: translate.instant("sales.customer"), value: ({ customer }) => customer },
  { header: translate.instant("sales.total"), value: ({ total }) => total, decimals: 2 },
];
// sales_2026-11-01_2026-11-13.xlsx
saveSheets([sheetOf("Sales", columns, sales)], "sales", from, to);
```

- Numbers stay numbers, so Excel writes them in its own language and sums them; `decimals` is how many they show. Days and moments are text as the screen writes them (`dayCell`, `momentCell`).
- What people typed is always text: a cell starting with `=`, `+`, `-` or `@` (full-width ones too), a tab or a line break is stored as text and marked so (Excel's `'`), and editing it doesn't turn it into a formula.
- Sheet names are cut to Excel's 31 characters, without the ones it refuses, and kept apart when two come out the same.
- `readXlsx(bytes)` gives each sheet's rows of cells that hold something (`col`, `text`, `value`), `textsOf(row)` a row's texts; it throws `NotXlsxError` on anything else (an old `.xls`, a PDF). Finding a document's fields among them is the app's.

A spec reads what a screen saved with `catchSavedFiles` (`@elvis8899/kit-angular-testing`).

## Charts

```html
<app-chart [data]="history()" [label]="'stock.perDay' | translate" chartId="stock" kind="bar" yAxisName="m³" />
```

`app-chart` (`ChartComponent`, `@elvis8899/kit-angular/charts`) draws lines or bars over categories (days, weeks, months) with ECharts, which is a chunk of its own, some 500 kB, loaded with the first chart shown: import the component in pages loaded lazily, and nothing of it is in the first bundle. `loadCharts()` loads it sooner.

- `data` (`ChartData`): the `categories` and, per series, its `key`, `label`, a value or null per category, and how it's drawn (`stack`, `dashed`, `kind`, `right` for a second axis) and written (`format`, its unit); `notes` per category, marked ✎; `stackTotal`.
- Above it, a box per series shows or hides it (`defaultOn: false` starts hidden, `group` gathers some under a heading). The choice is remembered per `chartId` and, with a `BrowserLogin`, per account (`chartSeries:<account>:<chart>`): a `BrowserLogin` must be provided and keep its `accountId`, or everyone who uses the browser shares the choice.
- A screen reader gets the figures as a table named `label` (the series' names without one): a row per category, the series shown, the stacks' total and the notes. It's also what everyone sees when ECharts can't load, until the page reloads: a browser never asks again for a chunk that failed.
- Printed (`drawnPrintDocument`), it's in the light colours and as wide as the sheet whatever the screen, with the names of the series shown in place of their boxes.
- Its texts are `KitTexts.chart`, optional until the app shows a chart, which throws without them.
- Its colours are `chartPalette`, in order of the series, told apart in both schemes. An app's own: `{ provide: CHART_PALETTE, useValue: { light: ["#…"], dark: ["#…"] } }`.
- `chartSheet(name, data, { category, notes })` is the chart's figures as a sheet for `saveSheets`.

Its specs call `chartTesting()` (`@elvis8899/kit-angular-testing/charts`).

## A screen's data

```ts
readonly books = injectScreenData(log, {
  watch: [RESOURCE.BOOKS, { resource: RESOURCE.USERS, key: this.id }],
  load: () => this._api.get("books"),
});

readonly page = injectScreenData(log, {
  params: () => this.query(), // a load per value
  keep: (before, after) => before.search === after.search, // another page keeps the rows
  load: (query) => this._api.get("books", { query }),
});

remove(book: Book) {
  this._api.delete("books/:id", { params: { id: book.id } })
    .subscribe(this.books.changed("books.removed", { title: book.title }));
}
```

`books()` is undefined while it loads, null when it failed (logged, its message shown; `quiet` only logs), then the value, which a later load keeps meanwhile: what `*appLoaded` takes. It loads again when a watched resource changes, once for the changes that come together (half a second, `debounce` for longer), on `reload()`, and after a write that subscribes with `changed(message, params?)`.

A resource is watched by its name, or with some of its change's other fields, only for the changes of those values or of none in particular. The change's shape is the app's, registered beside its routes, and its live updates and notifications are provided once, in the app's config and its specs' setup:

```ts
interface ApiRegister {
  routes: ApiRoutes;
  change: ResourceChange; // { resource: Resource; key?: string }
}

{ provide: LiveChanges, useExisting: LiveUpdatesService }, // changes(resource): Observable<ResourceChange>
provideNotifications(), // Notifier and ErrorNotifier: where the messages go
// The specs' setup only: a change loads at once
{ provide: CHANGE_SETTLE_MS, useValue: 0 },
```

`loadedTogether({ order, config })` is one such value of several, for one `*appLoaded`; `injectReloads(changes, reloads?, wait?)` the same settling for a screen not built on `injectScreenData`, and `afterChange(log, notify, reload)` the observer `changed` is made of.

## Screens' building blocks

| Export                                             |                                                                                                                                                                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `injectSaving(log)`                                | A save's requests, one at a time, a signal true meanwhile; a failure logged and its message shown through `ErrorNotifier`, unless `refused` takes it.                                                       |
| `ErrorNotifier`                                    | Where failures' messages go: `provideNotifications()`, or a class of the app's own with `errorMessage(message)`.                                                                                            |
| `reportError(log, notify)`, `orNull(log, notify?)` | A failed request logged and shown; a load that fails as null.                                                                                                                                               |
| `isApiRefusal(error)`                              | The error is the API's refusal (its body, with a `code`), not a request that never reached it or that it failed to answer (a 5xx, coded or not): a refresh it refused ends the session, a lost one may not. |
| `isChangedMeanwhile(error)`                        | The API refused a write because another save got there first (kit-server's `changedMeanwhileError`): reload before trying again.                                                                            |
| `Logger`, `LogLevel`                               | A console logger by source; `Logger.enableProductionMode()` keeps warnings and errors; `Logger.outputs` for more outputs.                                                                                   |
| `img[appAuthSrc]`                                  | `AuthSrcDirective`: an image behind the token, loaded through the interceptors and shown from an object URL, `fallback` meanwhile or when it fails.                                                         |
| `objectUrlOf(blob)`                                | A blob signal's object URL, freed when it changes and when the component goes.                                                                                                                              |
| `*matCellDef="let row; dataSource: data"`          | `CellDefDirective`: a mat-table cell's row typed from the table's data.                                                                                                                                     |
| `[appTemplateContext]`, `templateContext<C>()`     | `TemplateContextDirective`: an `<ng-template>`'s `let-` variables typed.                                                                                                                                    |
| `injectIsSmallScreen()`, `smallScreenQuery`        | Whether the window is narrower than 768px, following resizes.                                                                                                                                               |
| `injectListLimit(max)`, `provideListLimit(n)`      | How many rows a long list draws; a spec lowers it for every list.                                                                                                                                           |
| `offered(entries, chosen)`                         | What a picker offers: the active entries plus those already chosen.                                                                                                                                         |
| `startFrom(record)`                                | A form's starting values from the record it edits, or blanks.                                                                                                                                               |
| `pastedRows(text)`                                 | Rows pasted from a spreadsheet.                                                                                                                                                                             |
| `ExplicitRouteReuseStrategy`                       | Reuses a route's component when its config or component is the same.                                                                                                                                        |
| `button[appBusy]` (`@elvis8899/kit-angular/busy`)  | `BusyDirective`: a Material spinner over a button's label while its request runs. `/material` exports it too, with everything that entry holds: a dialog in the first bundle imports this one.              |

The directives keep the `app` prefix the apps' templates already use.

## Screen pieces

Standalone, from the entry named; their fixed words come from `provideKitTexts`.

```html
<app-page-header title="books.title" subtitle="books.subtitle" hint="books.help">
  <ng-container pageActions>
    <button (click)="print()" matButton appPageMore><mat-icon>print</mat-icon> {{ "common.print" | translate }}</button>
    <button (click)="create()" matButton="filled">{{ "books.create" | translate }}</button>
  </ng-container>
</app-page-header>

<app-customized-table [data]="books" empty="books.none">
  <ng-container matColumnDef="title">…</ng-container>
  <ng-container matColumnDef="actions">
    <th *matHeaderCellDef mat-header-cell></th>
    <td *matCellDef="let book; dataSource: books" mat-cell><app-row-actions [actions]="actions" [row]="book" /></td>
  </ng-container>
</app-customized-table>
```

| Export                                                                   |                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-page-header`, `[appPageMore]` (`/material`)                         | A page's title (`titleParams` for its placeholders), subtitle, an ⓘ `hint`, and its actions (`pageActions`). On a phone, those marked `appPageMore` hide and are listed in a ⋮ menu.                                            |
| `app-customized-table` (`/table`)                                        | A paginated table with its progress bar, empty message (`empty`) and paginator; the page projects its columns, `columns` picks those shown.                                                                                     |
| `PaginatedDataSource`, `pageQuery(req)` (main entry)                     | The table's rows, asked of the API a page at a time (`queryBy`, `sortBy`, `refresh`), and a request's `page` and `limit` as a list's query string takes them. Their types: `PageRequest`, `PaginatedEndpoint`, `PaginatedSort`. |
| `*appLoaded="rows(); let rows; failed: 'x'; empty: 'y'"` (`/material`)   | A value loaded as undefined (loading), null (failed), then itself: the progress bar, a message, or the content. `app-load-state` is what it shows meanwhile.                                                                    |
| `app-row-actions`, `RowAction<T>` (`/material`)                          | A row's ⋮ menu, its actions defined once for every row.                                                                                                                                                                         |
| `app-dialog-actions` (`/material`)                                       | A dialog's Cancel and primary button, with the spinner while `busy`, when the dialog stays open; submits `form` or emits `accept`; `destructive` in the error colour, its dismiss Back; `closeOnly` a single Close.             |
| `app-form-card` (`/forms`)                                               | A form page's card: title, subtitle, fields, and its buttons (`formActions`).                                                                                                                                                   |
| `[appHint]`, `app-info-hint` (`/material`)                               | A tooltip that also opens on a tap, for an element whose meaning isn't obvious (text already translated), and an ⓘ button with one (`text` a key, `params`).                                                                    |
| `app-suggestions` (`/forms`)                                             | A free-text field's suggestions, the earlier `values` containing what its `control` holds; `matching(values, typed)` (main entry) is the rule.                                                                                  |
| `app-theme-toggle` (`/material`), `ThemeService`, `DEFAULT_THEME` (main) | The system's scheme, light or dark: the menu, the service (`preference`, `colorScheme`, `setPreference`; injected at the app's start), and the choice until the user makes one, `"auto"` unless the app provides another.       |
| `app-search-field` (`/forms`)                                            | A list's search, its text `[(text)]` or a form's `[control]`. `matchesWords(typed, ...texts)` (main entry) is the filter: every word typed, in any order, ignoring accents, case and spaces.                                    |
| `app-search-select`, `app-person-select` (`/forms`)                      | A select with a search at the top of its list, for long lists: `options`, one or `multiple`, in the language's order unless `ordered`; an inactive option is offered only while picked. The second is over people.              |
| `injectShowFirstInvalid()` (`/forms`)                                    | A function for a refused save: scrolls to the first invalid field and focuses it.                                                                                                                                               |
| `app-report-table`, `[appStackable]` (`/table`)                          | "Report tables", below.                                                                                                                                                                                                         |
| `input[appSelectOnFocus]` (main entry)                                   | Selects what's in the field when it takes the focus, so what's typed replaces it.                                                                                                                                               |
| `[appScrollArea]="name"` (main entry)                                    | A box a keyboard can scroll while its content doesn't fit and holds nothing Tab stops at.                                                                                                                                       |
| `readPreference`, `readPreferenceText`, `writePreference` (main entry)   | A choice remembered in this browser, which blocked storage only forgets.                                                                                                                                                        |

### Report tables

A read-only table of figures, its columns defined once in TypeScript:

```ts
protected readonly columns: ReportColumn<Line>[] = [
  { key: "title", header: "books.title", value: (line) => line.title },
  { key: "cost", header: "books.cost", value: (line) => line.cost, format: "money" },
];
```

```html
<app-report-table [columns]="columns" [rows]="lines()" empty="books.none" />
```

It scrolls in its own box, or, on a phone where it doesn't fit, stacks each row as a card. `ReportColumn`'s comments say what a column takes, `totals` (and `summedTotals`) the last row, and `<ng-template appReportCell="status" [appReportCellRows]="lines()" let-line>` draws a column's cell that's more than text. Its money is written as `MONEY_FORMAT` says ("Numbers"). It needs the kit's styles, in the app's `styles.scss`:

```scss
@use "@elvis8899/kit-angular/styles";
```

They are `.data-table` (with `.compact`, `.num`, `.strong`, `.actions`), `.table-scroll` and `.scroll-fade`, which a table the app writes by hand uses too; `[appStackable]` on it gives it the cards.

### Dialogs

From `@elvis8899/kit-angular/dialogs`.

```ts
@Component({ selector: "app-book-dialog", … })
export class BookDialogComponent extends StronglyTypedDialog<Book | null, boolean> {
  // this.data: Book | null; this.dialogRef.close(true)
}
/** What its callers inject: `inject(BookDialog).open(book)` answers whether it saved. */
export const BookDialog = opener(BookDialogComponent, { width: "520px", result: saved });
```

- `opener(component, { width, result, disableClose? })`: an injectable that opens the dialog at its width (the screen's at most) and answers what `result` reads from what it closed with: `saved` (closed with `true`), `valueOrNull`, `valueOr(fallback)`, `closed`. A caller's spec stands in for it: `{ provide: BookDialog, useValue: { open } }`. `TypedDialog.open(component, config)` is the plain form.
- `ConfirmDialog.confirm({ title, message, messageParams?, details?, confirmLabel?, destructive? })`: emits true only when the user confirms; its dismiss says Back (`KitTexts.back`). `details` are lines already written, listed under the message.
- `provideUnsavedChanges({ layers? })`, in the app's config: nothing a person changed is dropped without asking. In every dialog, a click outside, Escape or Back asks first when its form was touched (`ng-dirty`), or when the dialog's own `hasUnsavedChanges()` says so; with nothing changed it closes at once. Its own buttons never ask (they close it with a value), and one that's `busy` waits. A page whose route has `canDeactivate: [unsavedChangesGuard]` and that has `hasUnsavedChanges()` (`HasUnsavedChanges`) is asked about on a link and on Back. Back closes an open menu or list first, and the `layers` the app names: selectors of what it opens over the screen and closes on Escape (its phone's menu, `.scrim`).
- With `{ provide: BrowserLogin, useExisting: CredentialsService }`, a login that ended leaves the page without asking.

An app whose first bundle opens no dialog takes the same `provideUnsavedChanges` from `@elvis8899/kit-angular/unsaved-changes`: the question and Material's dialog then load after the first page (some 180 kB in an app with no other use of them there). Until they do, the browser's own `confirm()` asks, in the same words; and when they can't (no connection, a new deploy), it asks in that tab until the page reloads, since a browser never asks again for a chunk that failed. It asks of every `StronglyTypedDialog` as the kit's question does; of a dialog of another kind that only its `hasUnsavedChanges()` could tell about, once something was typed or picked in it. `unsavedChangesGuard` stays in `/dialogs`, for the routes loaded lazily. An app with a dialog in its first bundle gains nothing by it.

What leaves the screen by the app's own doing (a notification tapped) asks, waits and closes as Back does with `OpenDialogs`: `isChanged(ref)` and `isSaving(ref)` of an open dialog (`MatDialog.openDialogs`), and `closeLayer()`, the menu, list or layer of the app's open on top.

A code change of a form by a click (a line removed) marks it as dirty, or the dialog wouldn't know. `provideUnsavedChanges` gives the app its `LocationStrategy` (a `PathLocationStrategy`) and the dialogs' default options, so the app provides neither.

### Styles

The pieces take their colours, shapes and fonts from Material's system variables (`--mat-sys-*`), which the app's theme sets, and these of the app's own, each with a fallback:

| Variable                               | Where                                                               | Without it                           |
| -------------------------------------- | ------------------------------------------------------------------- | ------------------------------------ |
| `--space-1` … `--space-5`              | Padding and gaps                                                    | 4, 8, 16, 24 and 32px                |
| `--card-background`                    | A table's and a form card's background                              | `--mat-sys-surface-container-lowest` |
| `--table-border`                       | A table's border                                                    | `--mat-sys-outline-variant`          |
| `--table-header-background`            | A report table's header and totals                                  | `--mat-sys-surface-container`        |
| `--table-hover`                        | The row under the pointer                                           | 5% of `--mat-sys-on-surface`         |
| `--table-end-space`                    | Under a report table                                                | 3px                                  |
| `--row-height`, `--row-height-compact` | A report table's rows                                               | 48px, 32px                           |
| `--save-row-height`                    | How far above a phone's `.save-row` a message with an action stands | 72px                                 |
| `--cell-padding`                       | A report table's cells                                              | 4px 12px                             |

`@use "@elvis8899/kit-angular/styles/filters";`, in the app's global styles too, lays out every screen's filters alike; it's apart since an app may have a `.filters` of its own, which it then drops. They go by the room they have, not the window's: side by side on a desk, the search taking what's left; two a line on a phone, the search on a line of its own.

```html
<div class="filters">
  <!-- each child is a field -->
  <app-search-field … />
  <mat-form-field>…</mat-form-field>
  <div class="filter-pair">…</div>
  <!-- two fields never parted: a period's days -->
  <mat-form-field class="filter-line">…</mat-form-field>
  <!-- a line of its own on a phone -->
  <div class="filter-actions">…</div>
  <!-- the rest, last: checkboxes, toggles, "Clear" -->
</div>
```

A field's natural width is 11.25rem, or the screen's `--filter-width`. They may sit among `app-page-header`'s actions. So no screen lays out its own again, Stylelint refuses the classes in the components' styles (`.stylelintrc`):

```json
{
  "overrides": [
    {
      "files": ["src/app/**/*.scss"],
      "rules": {
        "selector-disallowed-list": [["/\\.filter(s|-pair|-line|-actions)(?![\\w-])/"], { "message": "The filters' layout is one for every screen: kit-angular/styles/filters" }]
      }
    }
  ]
}
```

A few class names are the app's to style, and nothing is missing without them: `save-row` (a save bar at the bottom of a phone), `has-hint` (an element with `appHint`), `message` (what `*appLoaded` says).

## Development

From the repository's root: `bun run kit:build`, `bun run kit:test`. In this folder: `bun run build` (ng-packagr, to `dist/`, the package npm gets: `publishConfig.directory`), `bun run typecheck` (TypeScript 6, the specs included), `bun run test` (Vitest through Angular's unit-test builder, 100% coverage). The specs run on `@elvis8899/kit-angular-testing` (its matchers registered by `src/testing/testSetup.ts`; built after this package, which it imports) and call `src/testing/specRoutes.ts`'s routes, registered as an app registers its own. `package.json`'s `exports` point into `dist/` for the workspace's apps; ng-packagr writes the published `dist/package.json`'s own (and warns that it replaces them).
