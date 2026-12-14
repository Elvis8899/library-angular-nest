# @elvis8899/kit-angular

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
