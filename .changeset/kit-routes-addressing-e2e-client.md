---
"@elvis8899/kit-routes": minor
"@elvis8899/kit-server": minor
"@elvis8899/kit-angular": minor
---

How a client names a route, by its method and path, is kit-routes' (README, "Addressing"), for both tiers: `RouteMap`, `PathOf<M, Routes, Content?>` (the JSON routes' paths with a method; `true` keeps those answering a file's bytes, for a refusal), `ContentPathOf<M, Routes>`, `RouteAt<M, P, Routes>`, `IsContent<R>` and `CallRequestOf<R, FileT>` (a route's request, an upload's file as the client holds one). kit-angular's `PathOf`, `ContentPathOf`, `RouteAt` and `CallRequest` are now those, over the registered routes by default: nothing changes for an app.

`@elvis8899/kit-server/testing` gains `e2eClient(tables, http, { prefix })`, the typed client an app's e2e specs call its routes with, from Grupo Terra's `e2eApi.ts`: `api.get | post | put | delete(path, request?, { headers }?)` name a route as `ApiService` does, expect its status (201, 204 or 200) and answer its body read with the route's contract; `api.download` and `api.downloadPost` answer a `content` route's bytes (`FileAnswer`: `type`, `disposition?`, `bytes`); `refusal.*` make the same calls expecting a refusal (`Refusal`: `status`, `code?`, `details?`), its code typed by the route's `errors`. It takes the HTTP agent as a shape (`E2eAgent`, which supertest's `request(server)` fits), so `/testing` still imports no test runner and no agent. Like `ApiService`, it leaves out a query parameter that is null or blank, besides undefined, and sends a `Date` as its ISO text; an upload's file is `{ name, bytes }`.

To migrate an app's e2e specs:

- `test/util/e2eApp.ts`: `const http = () => request(app.server)`, and the app's value spreads `...e2eClient(apiRouteTables, http, { prefix: apiPrefix })` beside `http` (its interface `extends E2eClient<ApiRoutes>`).
- Grupo Terra: delete `test/util/e2eApi.ts` (its types and its client) and import `E2eClient` instead of `E2eApi`/`E2eRefusal`; the calls stay as they are (`e2e.api.*`, `e2e.refusal.*`, `e2e.api.download`). `Refusal.code` is now typed by its route, which `toEqual` doesn't check: a spec comparing `refusal.code` with `===` against a code its route doesn't list no longer compiles, and should list it in the route or expect what the route answers. A spec sending a blank query parameter to test the API's reading of it goes through `e2e.http()`. `UploadFile`, `FileAnswer`, `CallOptions` and `Refusal` come from `@elvis8899/kit-server/testing`.
- Quintal Mágico and others on `e2e.http()` with `bodyOf(Contract, …)`: adopt it spec by spec, `await e2e.api.get("albums/:id", { params: { id } })` for `bodyOf(Album, e2e.http().get(url))`, `e2e.refusal.*` for a status and code; keep `e2e.http()` for a body the contract refuses, a raw body and paths outside the contracts.
