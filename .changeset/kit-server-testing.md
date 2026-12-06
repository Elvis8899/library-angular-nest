---
"@elvis8899/kit-server": minor
---

`@elvis8899/kit-server/testing`, a second entry point for what an app's specs check of the kit's promises, which every app copied into its `test/util`. It imports no test runner: each check answers the problems it finds, which the specs expect empty (README, "Testing").

- `runChecks(...checks)`, the specs' `UseCaseObserver` (`ready()` before the tests, `failures()` after each), with `changeCheck({ eventKey, exempt })` (a command that succeeded announced its change, or said it changed nothing) and `routeErrorCheck(modules, { user })` (a refusal is one the run's own route documents). It finds a run's route by the literals its binding puts in the input, calling each binding with a request standing for any: an upload's form included, and what the request gave counts as a literal that holds whenever the input has a value there. `RunCheck` for an app's own; `routeUseCases(modules, options)` and `presentLiteral` for a spec of its bindings.
- `unservedRoutes(modules, tables)`, `undocumentedRoutes(document, tables, prefix)` and `unprovidedUseCases(container, files)`, the contract routes spec; `domainErrorProblems(files, { locales })`, the domain errors spec; `moduleExports({ dir, pattern, load })` reads the files they take.
- `moduleBoundaries(modules, { shared, open })`: each module's classes and route checks take only its own providers, the shared module's, the `open` tokens, the container and its `uses`; the shared module takes nothing of the others'; every use is another module's provider some class takes; no two modules share a name. `AppModule.uses` is documented as what this checks, no longer as an app's spec file.
- `handlerContainer({ defaults, providers, observer })` and `typedGet` for the use cases' specs, and `boundRoute`, `checkedRequest` and `passes` for a `RouteCheck`'s.

Breaking: the main entry no longer exports what only specs read, now `/testing`'s: `runNameOf`, `useCasesOf`, `documentedCodes`, `isUseCase`, `subscribeAll`, `tokenOf`, `dependenciesOf`, `errorAnswer` (and `ErrorAnswer`), `domainErrorStatuses` and `servedPath`. `domainErrorBody`, `UseCaseObserver`, `observedRuns`, `UseCaseRun` and `joinModules` stay.

To migrate an app's backend:

- Delete `test/util/routeErrors.ts`, `screenChanges.ts`, `useCaseChecks.ts`, `typedGet.ts` and `routeChecks.ts`. Add `test/util/runChecks.ts`, `export const appRunChecks = runChecks(changeCheck({ eventKey: RESOURCE_CHANGED, exempt: changesNoScreen }), routeErrorCheck(appModules, { user: (id) => ({ sub: id, email: id, role: id }) }))` (the user the app's checks set, a list field as a list: `permissions: []`), and a setup file `test/util/runChecks.setup.ts` with `beforeAll(() => appRunChecks.ready())` and `afterEach(() => { expect(appRunChecks.failures(), "use case runs the run checks refuse").toEqual([]); })`, which replaces the two old ones in `vitest.config.mts`'s `setupFiles`.
- `test/util/handlerModule.ts`: build the container with `handlerContainer({ defaults, providers, observer: appRunChecks })` (and `subscribeAll` from `/testing`); `test/util/e2eApp.ts`: `container.override(UseCaseObserver, appRunChecks)` and `typedGet` from `/testing`.
- `contractRoutes.e2e-spec.ts`: `expect(unservedRoutes(appModules, apiRouteTables)).toEqual([])`, `expect(undocumentedRoutes(swaggerJson, apiRouteTables, apiPrefix)).toEqual([])`, and `unprovidedUseCases(e2e.container, await moduleExports({ dir: "src/modules", pattern: /^\w+\/(commands|queries)\/\w+\.(command|query)\.ts$/, load: (path) => import(`@modules/${path}`) }))`.
- `domainErrors.unit-spec.ts`: `expect(domainErrorProblems(await moduleExports({ … /^\w+\/domain\/\w+\.errors\.ts$/ … }), { locales })).toEqual([])`.
- A new `moduleBoundaries.unit-spec.ts`: `expect(moduleBoundaries(appModules, { open })).toEqual([])`, `open` being the tokens every module may take (each port's Reads, a module's exported ports), and fix what it finds.
- The route checks' specs import `boundRoute`, `checkedRequest` and `passes` from `/testing`; a spec reading `loadRoutes` calls `routeUseCases(appModules, { user })` and compares with `presentLiteral`; one importing a moved name (`servedPath`, `subscribeAll`, `errorAnswer`…) imports it from `/testing`.
- A refusal that passed before may fail now: an upload's binding is read, and a run is held to the route whose request-given fields its input has.
