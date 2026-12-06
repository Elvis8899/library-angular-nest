---
"@elvis8899/kit-angular": minor
---

`ApiService.downloadPost(path, request, options?)`: a POST `content` route's bytes as a `Blob`, made from what the call sends (its `body` or `upload`, with its `params` and `query`), typed by the route like every other call: a document's preview no longer needs `HttpClient`. `download(path, …)` stays GET's, unchanged. `ContentPathOf` takes the method first, `GET` by default (`ContentPathOf<"POST">`); code that passed it a route map (`ContentPathOf<Routes>`) passes `ContentPathOf<"GET", Routes>`.

`authInterceptor` shares only reads (GET) in flight: two writes to the same path both go, each getting its own answer, where the second used to get the first's and never reach the API (one save at a time per screen is `injectSaving`'s). The reads in flight are kept per injector (`ReadsInFlight`, provided in root), no longer in a module-level map that every app and spec shared. An app changes nothing: a screen that relied on a double click sending one write saves through `injectSaving`, which already sends one at a time.

An app with its own POST download (a service on `HttpClient`, with a lint override letting it import it) deletes it, its spec and the override, and calls `api.downloadPost(path, { body })`; its screens' specs answer the route through `apiTesting()`.
