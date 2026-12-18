# @elvis8899/kit-angular

The Angular side of [`@elvis8899/kit-routes`](../kitRoutes/README.md): `ApiService`, which calls an API's routes by their method and path, typed from the app's contracts, its interceptors, and the small building blocks the kit's apps share. It imports the routes as types only, so no Zod reaches the bundle. Built with ng-packagr (Angular Package Format, partial compilation), for Angular 22.

```bash
bun add @elvis8899/kit-angular @elvis8899/kit-routes
```

Peers: `@angular/core`, `@angular/common`, `@angular/router`, `@angular/cdk`, `rxjs` and `@elvis8899/kit-routes` (its types; the app's contracts depend on it and on `zod`), and `@angular/material` for `@elvis8899/kit-angular/material` only.

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## The app's routes

The app's contracts export their routes by `"METHOD path"` (kit-routes' `ApiRoutesOf`). The app names them once, by declaration merging, in a `.d.ts` its tsconfig includes:

```ts
// src/app/apiRoutes.d.ts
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
  private readonly _credentials = inject(CredentialsService);
  private readonly _authentication = inject(AuthenticationService);
  private readonly _router = inject(Router);
  private readonly _passwordChange = inject(PasswordChangeDialog);

  // Typed as the kit's, so each key is still checked against the app's error codes
  override readonly renewals: SessionRecovery["renewals"] = {
    "auth.passwordChangeRequired": () => this._passwordChange.ask(),
  };

  refresh() {
    return this._credentials.credentials?.refreshToken ? this._authentication.refresh() : null;
  }
  end() {
    this._credentials.setCredentials();
    void this._router.navigate(["/login"]);
  }
}
```

Each option and each of the session's methods runs in the interceptor's injection context, so it can `inject`.

- `authInterceptor`: the token as `Authorization: Bearer`, the language (its first two letters) as `Accept-Language`, `Content-Language` and `lang`; a request with a `noauth` header goes as it is. A read (GET) of the same URL as one sent less than 250 ms ago (`sharedReadMs`) and still in flight shares it, so the parts of a page loading one record as it opens send one request. Asked for later, or once a write answered or failed, it goes again: a reload never gets a read sent before the change it's for, as long as the app waits longer than that after a live update before it reloads (the seed's `changeSettleMs`, 500). An app that reloads at once on a live update calls `inject(ReadsInFlight).written()` first. Writes always go (one at a time per screen is `injectSaving`'s), and the reads in flight are the injector's (`ReadsInFlight`), not the module's: a spec that builds the app's providers (an `appConfig` spec) and calls `HttpTestingController.verify()` sees the reads its startup sent in that injector, and expects or flushes them first.
- `errorInterceptor`: the API's refusals, recovered in one order the kit owns, the app's `SessionRecovery` (its `session`) answering each step:
  1. a read (GET) lost on the way is tried again: twice with no answer, up to five times on a proxy's 502/503/504 (`retryReads: false` turns it off). With `retryRefresh: true`, a refresh (the API's `refresh`) too: only with an API that takes the refresh token it just replaced again for a while (kit-server's sessions), as elsewhere a refresh it did receive, sent again, ends the session;
  2. a coded refusal in the session's `renewals` (`"auth.passwordChangeRequired": () => passwordDialog.ask()`): its tokens, and the request once more with them. Type the override as `SessionRecovery["renewals"]`, as above: a type of its own (or none, inferred from the object) would no longer check its keys against the app's error codes;
  3. a 401: new tokens (`refresh()`), or when the API refuses the refresh `loginAgain(request)` (a login over the page, which keeps what the screen holds; it gets the request, to skip logging out), and the request once more with them. A refusal is a 401, or another 4xx with the API's JSON. Any other failure of the refresh (no connection, a proxy's page, a 5xx even with a code, a 408 or 429) keeps the login: neither `loginAgain` nor `end()` is called, the request fails with the refresh's error (`unknownError()`, or the API's), not with its own 401, and the next request refreshes again. So `refresh()` passes its request's error on as it came, not wrapped; an error of the app's own (no refresh token, another tab logged out) counts as the session's end;
  4. the request sent again isn't refreshed again: only a renewal its refusal asks for is answered; and after a 401 with the session's `accessChangedCode` (`"auth.accessChanged"`, kit-server's sessions), a guard's 403 calls `lostAccess()` (home, and the error the request fails with) instead of ending the session. After any other 401 a guard's 403 still ends it;
  5. what's left fails: a 401, or a 403 without a `code` (a guard's), ends the session (`end()`), but on login and refresh (`isAuthRequest`: by default the API's own, `API_URL` + `/login` and `/refresh` exactly, so a route like `users/me/login` refreshes as any other), whose callers decide; the caller gets the API's error with its `messages` in `language`, else `fallbackLanguage` (`inLanguage`), else as it came, or as `errorOf` makes it for an app that writes its texts itself (`errors.<code>`), and `unknownError()` for an answer that isn't the API's JSON.

  A session answers only `refresh` and `end`; the rest is optional, and left out keeps the session's end: no login again, no renewals, a guard's 403 always ending it. `readRetries`, `restartRetries` and `retryDelayMs` are the retries' numbers, for specs that wait through them.

## Screens' building blocks

| Export                                                |                                                                                                                                                                                                             |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `injectSaving(log)`                                   | A save's requests, one at a time, a signal true meanwhile; a failure logged and its message shown through `ErrorNotifier`, unless `refused` takes it.                                                       |
| `ErrorNotifier`                                       | Where failures' messages go: the app provides it, `{ provide: ErrorNotifier, useExisting: NotificationService }` (a class with `errorMessage(message)`).                                                    |
| `reportError(log, notify)`, `orNull(log, notify?)`    | A failed request logged and shown; a load that fails as null.                                                                                                                                               |
| `isApiRefusal(error)`                                 | The error is the API's refusal (its body, with a `code`), not a request that never reached it or that it failed to answer (a 5xx, coded or not): a refresh it refused ends the session, a lost one may not. |
| `isChangedMeanwhile(error)`                           | The API refused a write because another save got there first (kit-server's `changedMeanwhileError`): reload before trying again.                                                                            |
| `Logger`, `LogLevel`                                  | A console logger by source; `Logger.enableProductionMode()` keeps warnings and errors; `Logger.outputs` for more outputs.                                                                                   |
| `img[appAuthSrc]`                                     | `AuthSrcDirective`: an image behind the token, loaded through the interceptors and shown from an object URL, `fallback` meanwhile or when it fails.                                                         |
| `objectUrlOf(blob)`                                   | A blob signal's object URL, freed when it changes and when the component goes.                                                                                                                              |
| `*matCellDef="let row; dataSource: data"`             | `CellDefDirective`: a mat-table cell's row typed from the table's data.                                                                                                                                     |
| `[appTemplateContext]`, `templateContext<C>()`        | `TemplateContextDirective`: an `<ng-template>`'s `let-` variables typed.                                                                                                                                    |
| `injectIsSmallScreen()`, `smallScreenQuery`           | Whether the window is narrower than 768px, following resizes.                                                                                                                                               |
| `injectListLimit(max)`, `provideListLimit(n)`         | How many rows a long list draws; a spec lowers it for every list.                                                                                                                                           |
| `offered(entries, chosen)`                            | What a picker offers: the active entries plus those already chosen.                                                                                                                                         |
| `startFrom(record)`                                   | A form's starting values from the record it edits, or blanks.                                                                                                                                               |
| `pastedRows(text)`                                    | Rows pasted from a spreadsheet.                                                                                                                                                                             |
| `ExplicitRouteReuseStrategy`                          | Reuses a route's component when its config or component is the same.                                                                                                                                        |
| `button[appBusy]` (`@elvis8899/kit-angular/material`) | `BusyDirective`: a Material spinner over a button's label while its request runs.                                                                                                                           |

The directives keep the `app` prefix the apps' templates already use.

## Development

From the repository's root: `bun run kit:build`, `bun run kit:test`. In this folder: `bun run build` (ng-packagr, to `dist/`, the package npm gets: `publishConfig.directory`), `bun run typecheck` (TypeScript 6, the specs included), `bun run test` (Vitest through Angular's unit-test builder, 100% coverage). The specs run on `@elvis8899/kit-angular-testing` (its matchers registered by `src/testing/testSetup.ts`; built after this package, which it imports) and call `src/testing/specRoutes.ts`'s routes, registered as an app registers its own. `package.json`'s `exports` point into `dist/` for the workspace's apps; ng-packagr writes the published `dist/package.json`'s own (and warns that it replaces them).
