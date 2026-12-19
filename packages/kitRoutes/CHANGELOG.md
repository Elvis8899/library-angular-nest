# @elvis8899/kit-routes

## 0.9.0

### Minor Changes

- 2db24e6: A guard against a save over someone else's change (kit-server's README, "Edits over someone else's change"). `editGuard({ changed })`, made once with the app's error, gives `editedForm(Request)<Record>({ … })`, the fields an edit form covers, whose `fingerprint` the record's answer carries and whose `guard` refuses a save when they're no longer what the form opened; `takeAsRead`, for the write that takes the row only as read, and `ifAsRead` for its fake. kit-routes' `editFingerprint` and `editQuery` carry the fingerprint; `editGuardCases` and `savedAsReadProblems` (`/testing`) and kit-angular-testing's `expectStaysWhenRefused` are its specs. Nothing changes for an app that doesn't use it.

  An app bringing the guard to screens people have open takes their saves without a fingerprint for one deploy: `acceptMissing: true` and `editQuery(…).partial()`, both gone in the next. An app with the same guard of its own keeps the fingerprints its open tabs hold: what's hashed is the same. It deletes its copy, makes its guard from `editGuard`, and:

  - `guardIn(opened, before, recordOf)` is `guard(opened, before, recordOf)`;
  - `ifAsRead` takes the revision held, `this.rows.get(id)?.updatedAt`, not the row;
  - a form that doesn't cover its request doesn't load, so a spec that checks it goes.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.1

### Patch Changes

- bca77a0: A route's body that may be left out works on both sides:

  - kit-server: `body: Named.optional()` (or `.prefault(…)`, `.default(…)`) no longer stops the API from starting; the document refers to `Named`, and says the body isn't required, as it now does for a contract that is itself optional;
  - kit-routes: `RouteRequest`'s `body` is optional then, so kit-angular's `ApiService` takes the call with no request, `api.post("items/renames")`, as `e2eClient` did.

## 0.6.0

No changes in this release.

## 0.5.0

### Patch Changes

- 77cf4f1: Docs: `contractSchemas()` sees only the contracts registered so far, as a schema registers when its file loads; a spec reading them loads the files it expects first, with a side-effect import when it imports nothing else of them.

## 0.4.0

### Minor Changes

- 0f7f99e: How a client names a route, by its method and path, is kit-routes' (README, "Addressing"), for both tiers: `RouteMap`, `PathOf<M, Routes, Content?>` (the JSON routes' paths with a method; `true` keeps those answering a file's bytes, for a refusal), `ContentPathOf<M, Routes>`, `RouteAt<M, P, Routes>`, `IsContent<R>` and `CallRequestOf<R, FileT>` (a route's request, an upload's file as the client holds one). kit-angular's `PathOf`, `ContentPathOf`, `RouteAt` and `CallRequest` are now those, over the registered routes by default: nothing changes for an app.

  `@elvis8899/kit-server/testing` gains `e2eClient(tables, http, { prefix })`, the typed client an app's e2e specs call its routes with, from Grupo Terra's `e2eApi.ts`: `api.get | post | put | delete(path, request?, { headers }?)` name a route as `ApiService` does, expect its status (201, 204 or 200) and answer its body read with the route's contract; `api.download` and `api.downloadPost` answer a `content` route's bytes (`FileAnswer`: `type`, `disposition?`, `bytes`); `refusal.*` make the same calls expecting a refusal (`Refusal`: `status`, `code?`, `details?`), its code typed by the route's `errors`. It takes the HTTP agent as a shape (`E2eAgent`, which supertest's `request(server)` fits), so `/testing` still imports no test runner and no agent. Like `ApiService`, it leaves out a query parameter that is null or blank, besides undefined, and sends a `Date` as its ISO text; an upload's file is `{ name, bytes }`.

  To migrate an app's e2e specs:

  - `test/util/e2eApp.ts`: `const http = () => request(app.server)`, and the app's value spreads `...e2eClient(apiRouteTables, http, { prefix: apiPrefix })` beside `http` (its interface `extends E2eClient<ApiRoutes>`).
  - Grupo Terra: delete `test/util/e2eApi.ts` (its types and its client) and import `E2eClient` instead of `E2eApi`/`E2eRefusal`; the calls stay as they are (`e2e.api.*`, `e2e.refusal.*`, `e2e.api.download`). `Refusal.code` is now typed by its route, which `toEqual` doesn't check: a spec comparing `refusal.code` with `===` against a code its route doesn't list no longer compiles, and should list it in the route or expect what the route answers. A spec sending a blank query parameter to test the API's reading of it goes through `e2e.http()`. `UploadFile`, `FileAnswer`, `CallOptions` and `Refusal` come from `@elvis8899/kit-server/testing`.
  - Quintal Mágico and others on `e2e.http()` with `bodyOf(Contract, …)`: adopt it spec by spec, `await e2e.api.get("albums/:id", { params: { id } })` for `bodyOf(Album, e2e.http().get(url))`, `e2e.refusal.*` for a status and code; keep `e2e.http()` for a body the contract refuses, a raw body and paths outside the contracts.

- c53f4a8: Move every kit package to 0.4.0 together, in every `package.json` that lists one (the backend's, the frontend's and the contracts package's), in one commit, then check `bun pm ls --all` shows one kit-routes: a kit-server 0.4 beside contracts still on kit-routes 0.3 installs two copies of its named contracts' registry, and Swagger's `$ref`s point nowhere. An app on an older version applies every release's migration on the way, 0.3.1's plugin majors included (`@fastify/rate-limit` 11, `@fastify/swagger-ui` 6): the steps are in the repository's `packages/README.md`, "Upgrading an app".

  kit-angular's peer on kit-routes, and kit-angular-testing's on kit-angular and kit-routes, are `^0.4.0`, no longer `>=0.1.0 <1.0.0`: 0.4.0 imports types only kit-routes 0.4.0 has, which with `skipLibCheck` an older one would have turned into `any` without an error. Each later minor moves them with it (`^0.5.0`), so the installer warns until the kit packages match.

### Patch Changes

- 4830ee9: `contractRef`, `contractList` and `contractQuery` are deprecated: kit-server writes the OpenAPI document with its own, and they leave kit-routes' interface in a later minor. An app's specs that call them (a contracts package's `openapi.spec.ts`) keep `contractSchemas()`'s case and drop theirs. Their comments no longer speak of Swagger's decorators, and the README installs with `bun add`.

## 0.3.1

No changes in this release.

## 0.3.0

## 0.2.1

## 0.2.0

## 0.1.0

### Minor Changes

- The kit's first release. `@elvis8899/kit-routes`: route tables declared once with Zod (`route`, `oneOf`, and the types a client and a server read from a route), the named contracts' registry and their OpenAPI pieces, the wire's helpers (`Timestamp`, `page`, `PageQuery`, `optionalParam`, `QueryString`, `QueryParams`, `Sent`) and the error body, whose details and languages an app adds by declaration merging. `@elvis8899/kit-eslint-config`: `kitConfig`, the flat ESLint config the apps share (typescript-eslint's strict and stylistic type-checked rules with their common relaxations, Prettier, no relative imports, camelCase names), and `noRestrictedImports`.
