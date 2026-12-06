---
"@elvis8899/kit-server": minor
---

Use cases run without wiring: every `Container` prepares the use cases it builds with their run, so `serveApi` and `new Container(…)` no longer take a `prepare` option, and nothing else is ever prepared. `useCaseRuntime([tokens], (...deps, { events }) => hooks)` gives what the runs take besides the app's logger, publisher and clock: `UseCases`, a silent `UseCaseObserver`, the UUIDs and the `RunHooks`, the app's made from the tokens given plus the publisher, then `observedRuns(observer)`, which the runtime adds last itself, so the specs' run checks see every run whatever the app's hooks are. A use case built outside a container fails with "X runs only once a container built it".

Breaking: the package's index exports what an app uses, grouped by what it does (modules and the container; use cases, runs and hooks; a pipeline's steps; events; errors; HTTP; infrastructure), no longer every file's internals. Gone from it: `registerRoutes`, `RouteServices`, `inlineDisposition`, `openApiDocument`, `operationOf`, `errorBodySchema`, `DocumentOptions`, `errorsByStatus`, `errorEntry`, `StatusErrors`, `answerError`, `kindOfCode`, `commandDoneKey`, `dayIn`, `loggerOnRightR`, `summaryOf` and `logRequests` (`serveApi` writes the document and registers the routes and the request logs itself), and `preparation`, `Preparation`, `useCaseRunContext`, `useCaseProviders` and `uuidProviders` (what `useCaseRuntime` and every container do). The OpenAPI document no longer uses kit-routes' `contractRef`, `contractList` and `contractQuery`. Comments no longer describe Nest or io-ts, and the README installs with `bun add`.

To migrate an app:

- `shared/useCaseRuns.providers.ts`: replace `appRunHooks`, `useCaseProviders`, `uuidProviders` and `useCasePreparations` with `...useCaseRuntime([AuditLog, Metrics], (auditLog, metrics, { events }) => [logReceived, auditedRuns(auditLog), announcedRuns(events), timedRuns(metrics)])` beside the logger, metrics and publisher providers: no `observedRuns`, which the runtime adds.
- Delete `appPreparations` (`app.modules.ts`) and `prepare: appPreparations` (`app.setup.ts`), and `prepare: useCasePreparations` from the specs' containers (`test/util/handlerModule.ts`, a container spec).
- A spec of the hooks that lists `observedRuns(observer)` itself (a `useCase.unit-spec.ts` building `RunHooks` by hand) keeps it: `observedRuns` and `UseCaseObserver` stay exported.
- A spec asserting the old "runs only once built by a container that prepares use cases (useCaseRunContext)" message expects "runs only once a container built it".
