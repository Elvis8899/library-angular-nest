---
"@elvis8899/kit-routes": patch
"@elvis8899/kit-server": patch
"@elvis8899/kit-angular": patch
---

A route's body that may be left out works on both sides:

- kit-server: `body: Named.optional()` (or `.prefault(…)`, `.default(…)`) no longer stops the API from starting; the document refers to `Named`, and says the body isn't required, as it now does for a contract that is itself optional;
- kit-routes: `RouteRequest`'s `body` is optional then, so kit-angular's `ApiService` takes the call with no request, `api.post("items/renames")`, as `e2eClient` did.
