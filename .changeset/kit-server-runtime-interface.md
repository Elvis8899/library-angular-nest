---
"@elvis8899/kit-server": minor
---

Use cases run without wiring: every `Container` prepares the use cases it builds with their run (`useCaseRunContext`), so `serveApi`'s and `new Container(…)`'s `prepare` option is only for an app's own preparations (passing `useCaseRunContext` still works, applied once). `useCaseRuntime([tokens], (...deps, { events, observer }) => hooks)` gives what the runs take besides the app's logger, publisher and clock: `UseCases`, a silent `UseCaseObserver`, the UUIDs and the app's `RunHooks`, made from the tokens given plus the publisher and the observer. A use case built outside a container fails with "X runs only once a container built it".

Breaking: the package's index exports what an app uses, grouped by what it does (modules and the container; use cases, runs and hooks; a pipeline's steps; events; errors; HTTP; infrastructure), no longer every file's internals. Gone from it: `registerRoutes`, `RouteServices`, `inlineDisposition`, `openApiDocument`, `operationOf`, `errorBodySchema`, `DocumentOptions`, `errorsByStatus`, `errorEntry`, `StatusErrors`, `answerError`, `kindOfCode`, `commandDoneKey`, `dayIn`, `loggerOnRightR`, `summaryOf` and `logRequests` (`serveApi` writes the document and registers the routes and the request logs itself). `Preparation` and `preparation` moved to their own module, still exported. The OpenAPI document no longer uses kit-routes' `contractRef`, `contractList` and `contractQuery`. Comments no longer describe Nest or io-ts, and the README installs with `bun add`.

To migrate an app:

- `shared/useCaseRuns.providers.ts`: replace `appRunHooks`, `useCaseProviders`, `uuidProviders` and `useCasePreparations` with `...useCaseRuntime([AuditLog, Metrics], (auditLog, metrics, { events, observer }) => [logReceived, auditedRuns(auditLog), announcedRuns(events), timedRuns(metrics), observedRuns(observer)])` beside the logger, metrics and publisher providers.
- Delete `appPreparations` (`app.modules.ts`) and `prepare: appPreparations` (`app.setup.ts`), and `prepare: useCasePreparations` from the specs' containers (`test/util/handlerModule.ts`, a container spec).
- A spec asserting the old "runs only once built by a container that prepares use cases (useCaseRunContext)" message expects "runs only once a container built it".
