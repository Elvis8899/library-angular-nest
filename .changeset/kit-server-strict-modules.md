---
"@elvis8899/kit-server": patch
---

`serveApi({ strictModules })`: the container holds each module to its `uses` while it builds, the rule `moduleBoundaries` (`/testing`) checks in a spec, now one rule in two places (`moduleRule`). A module's provider, or a route check its routes name, taking a token its module neither provides nor lists among its `uses`, nor is the shared module's, an `open` one or the container, stops the API from starting with the error `moduleBoundaries` would report (`"MachineCostsQuery (machine) takes PurchaseLookup, purchasing's: list it among machine's uses (its defineModule's)"`); the shared module's providers take only the shared module's. `strictModules: true` names the shared module `shared`; `{ shared, open }` as `moduleBoundaries` takes them. Off by default. What `override` provides (an e2e spec's stand-ins) isn't held to it, nor what a preparation gives (a use case's run). `new Container(providers, { boundaries })` takes the same check (`ContainerBoundaries`) for a container made by hand. `AppModule`'s doc no longer says the container ignores `uses`.

To turn it on, an app whose `moduleBoundaries` spec passes (Grupo Terra's, Quintal's once it has one) adds `strictModules: true` to `serveApi` (or `{ shared, open }`, as its spec passes them to `moduleBoundaries`), and its e2e specs, which all start the app, then check it on every run.
