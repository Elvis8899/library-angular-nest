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
      refresh: () => (inject(CredentialsService).credentials?.refreshToken ? inject(AuthenticationService).refresh() : null),
      endSession: () => {
        inject(CredentialsService).setCredentials();
        void inject(Router).navigate(["/login"]);
      },
      errorOf: (body) => inLanguage(body, [inject(TranslateService).getCurrentLang(), "pt-BR"]),
      unknownError: () => new Error(inject(TranslateService).instant("errors.unknown")),
    }),
  ]),
);
```

Each option runs in the interceptor's injection context, so it can `inject`.

- `authInterceptor`: the token as `Authorization: Bearer`, the language (its first two letters) as `Accept-Language`, `Content-Language` and `lang`; a request with a `noauth` header goes as it is. A read (GET) of the same URL as one in flight shares it, so two screens loading one record send one request; writes always go (one at a time per screen is `injectSaving`'s), and the reads in flight are the injector's (`ReadsInFlight`), not the module's.
- `errorInterceptor`: a read (GET) lost on the way is tried again (twice with no answer, up to five times on a proxy's 502/503/504, `retryReads: false` turns it off); a 401 gets new tokens (`refresh`) and the request goes once more with them; a 401 no refresh fixed, or a 403 without a `code` (a guard's), ends the session (`endSession`), but on login and refresh (`isAuthRequest`), whose callers decide. The caller gets the API's error as `errorOf` makes it (the body itself by default; `inLanguage(body, languages)` puts its `messages` in the language as its `message`), or `unknownError()` for an answer that isn't the API's JSON.

## Screens' building blocks

| Export                                                |                                                                                                                                                          |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `injectSaving(log)`                                   | A save's requests, one at a time, a signal true meanwhile; a failure logged and its message shown through `ErrorNotifier`, unless `refused` takes it.    |
| `ErrorNotifier`                                       | Where failures' messages go: the app provides it, `{ provide: ErrorNotifier, useExisting: NotificationService }` (a class with `errorMessage(message)`). |
| `reportError(log, notify)`, `orNull(log, notify?)`    | A failed request logged and shown; a load that fails as null.                                                                                            |
| `isChangedMeanwhile(error)`                           | The API refused a write because another save got there first (kit-server's `changedMeanwhileError`): reload before trying again.                         |
| `Logger`, `LogLevel`                                  | A console logger by source; `Logger.enableProductionMode()` keeps warnings and errors; `Logger.outputs` for more outputs.                                |
| `img[appAuthSrc]`                                     | `AuthSrcDirective`: an image behind the token, loaded through the interceptors and shown from an object URL, `fallback` meanwhile or when it fails.      |
| `objectUrlOf(blob)`                                   | A blob signal's object URL, freed when it changes and when the component goes.                                                                           |
| `*matCellDef="let row; dataSource: data"`             | `CellDefDirective`: a mat-table cell's row typed from the table's data.                                                                                  |
| `[appTemplateContext]`, `templateContext<C>()`        | `TemplateContextDirective`: an `<ng-template>`'s `let-` variables typed.                                                                                 |
| `injectIsSmallScreen()`, `smallScreenQuery`           | Whether the window is narrower than 768px, following resizes.                                                                                            |
| `injectListLimit(max)`, `provideListLimit(n)`         | How many rows a long list draws; a spec lowers it for every list.                                                                                        |
| `offered(entries, chosen)`                            | What a picker offers: the active entries plus those already chosen.                                                                                      |
| `startFrom(record)`                                   | A form's starting values from the record it edits, or blanks.                                                                                            |
| `pastedRows(text)`                                    | Rows pasted from a spreadsheet.                                                                                                                          |
| `ExplicitRouteReuseStrategy`                          | Reuses a route's component when its config or component is the same.                                                                                     |
| `button[appBusy]` (`@elvis8899/kit-angular/material`) | `BusyDirective`: a Material spinner over a button's label while its request runs.                                                                        |

The directives keep the `app` prefix the apps' templates already use.

## Development

From the repository's root: `bun run kit:build`, `bun run kit:test`. In this folder: `bun run build` (ng-packagr, to `dist/`, the package npm gets: `publishConfig.directory`), `bun run typecheck` (TypeScript 6, the specs included), `bun run test` (Vitest through Angular's unit-test builder, 100% coverage). The specs run on `@elvis8899/kit-angular-testing` (its matchers registered by `src/testing/testSetup.ts`; built after this package, which it imports) and call `src/testing/specRoutes.ts`'s routes, registered as an app registers its own. `package.json`'s `exports` point into `dist/` for the workspace's apps; ng-packagr writes the published `dist/package.json`'s own (and warns that it replaces them).
