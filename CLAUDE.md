# CLAUDE.md

Guidance for Claude Code working in this repository.

## Overview

A library (book lending) app for Brazilian users: UI text, Swagger docs and error messages are in Portuguese. A Bun workspace (one root `package.json` and `bun.lock`; `bunfig.toml` keeps Yarn 1's hoisted layout):

- `backend/`: `@elvis8899/kit-server` on Fastify (no NestJS), Prisma 7 + PostgreSQL, Zod, fp-ts, JWT auth.
- `frontend/`: Angular 22 (standalone, zoneless), Angular Material, ngx-translate (pt-BR, en-US), Vitest on happy-dom.
- `packages/contracts/`: `@library/contracts`, what travels over HTTP (Zod schemas, enums) and the rules both apps apply.
- `packages/kit*/`: the `@elvis8899/kit-*` packages, published to npm for the apps built from this seed (`packages/README.md`): `kitRoutes` (`@elvis8899/kit-routes`, the generic part of the contracts: route tables, the named contracts' registry and OpenAPI pieces, the wire's helpers, the error body), `kitServer` (`@elvis8899/kit-server`, the generic server the backend runs on: the container, use cases and their run hooks, domain events and errors, Fastify serving the route tables), `kitEslintConfig` (`@elvis8899/kit-eslint-config`, the lint rules both apps share), `kitAngular` (`@elvis8899/kit-angular`, the frontend's typed API client, `ApiService` over the contracts' `ApiRoutes`, its interceptors and the screens' small building blocks), `kitAngularTesting` (`@elvis8899/kit-angular-testing`, the frontend's specs: Spectator's API on TestBed, DOM matchers, `apiTesting()` and `apiCall()`).

TypeScript 6.0 (Angular and typescript-eslint don't support 7 yet). Bun 1.4.5 (the root `package.json`'s `packageManager`) installs the workspace, runs its scripts and runs the backend: the API, its seed and scaffold, and its specs (`bun --bun vitest`), straight from the TypeScript, with no build. Node 26 (the root `.nvmrc`; run `source ~/.nvm/nvm.sh && nvm use` first) still runs the Angular CLI, the frontend's and the kit's tooling: `bun run` starts a package's bin with Node unless the script says `bun --bun`.

The repository is also a seed. `shared`, `auth`, `user`, `audit` and `liveUpdates` (backend) and the `auth`, `home`, `users` and `audit` pages are the **core**; `book` and `rental` (`books`, `rentals` pages) are the **lending example**. The example lives in its own folders; the few lines it needs in core files carry a `Lending example` comment (`git grep -i "lending example"` lists them). Keep it that way: no unmarked example code in core files, and core code and specs never use the example. The example follows the core's patterns, so it can be copied.

## Commands

```bash
# Repo root
bun install                  # everything; builds the kit and the contracts, installs the pre-commit hook (Prettier on the staged files of both apps and the contracts)
bun run contracts:watch          # rebuild the contracts while editing them (the apps import the build)
bun run kit:build | bun run kit:test | bun run kit:typecheck   # the kit's packages (packages/README.md); a kit change goes with a changeset (bun run changeset)
bun run build | bun run lint | bun run lint:check | bun run typecheck | bun run test   # all packages (lint: the contracts' Prettier too; typecheck: the backend and the frontend specs, which ng test doesn't check)

# backend/ — tests need Postgres and SeaweedFS: docker compose -f ../.docker/docker-compose-dev.yml up postgres storage -d
bun run test:migrate             # migrate the library-test database (bun run test:docker:up also resets and reseeds it)
bun run start:dev                # :3000, Swagger at /swagger/ (document at /swagger/json)
bun run test:cov                 # every suite, 100% coverage required (CI)
bun run test:module <module>     # one module's specs and coverage (quick loop)
bun --env-file=.env.test --bun vitest run <file> [-t "name"]   # single file/test, no coverage
bun run lint:changed             # lint:check of files changed since the last commit
bun run migrate --name <change>  # new migration; then bun run generate (Prisma 7 doesn't generate on migrate)
bun run migrate:check            # schema vs migrated test database (CI)
bun run scaffold <module> <useCase> command|query [--route r] [--fields "name:string,qty?:int"] [--method m] [--check roles|auth] [--spec unit|e2e|none]
                              # the use case, its binding, its contract and route, its spec; registered in <module>.module.ts (a new module started and joined to app.modules.ts)

# frontend/
bun run start                    # :4200, proxies /v1 to :3000
bun run test                     # 100% coverage required
bun run test:module <page>       # one pages/<page> folder
bun run lint:changed | bun run lint:styles
```

`make dockerDev` runs the whole dev stack behind nginx on `localhost:3000`. The API won't start without `JWT_SECRET_KEY`/`JWT_REFRESH_SECRET` (32+ characters) and the `S3_*` settings of a reachable storage; `.env.test` has test values.

While working, check with `lint:changed` and `test:module` (they only report); formatting isn't a lint rule, the pre-commit hook formats what's committed. Once at the end: `bun run lint` (fixes), `bun run typecheck`, then the full suites, since a module's run misses what other modules' specs cover.

## Conventions (lint enforces them)

- No relative imports. Aliases: backend `@src/ @test/ @shared/ @modules/ @db/ @scripts/` (defined in both `tsconfig.json` and `vitest.config.mts`); frontend `@app/ @shared/ @pages/ @env/`; `@library/contracts` in both.
- File and folder names camelCase with a role suffix (`createUser.command.ts`), except locale files and migrations.
- No `as` in the backend (`as const` is fine): type precisely or parse with Zod; a needed cast is `FPF.unsafeCoerce`.
- Both apps lint with Oxlint, type-aware: typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked` in Oxlint's names, from `@elvis8899/kit-eslint-config/oxlint`'s presets (`kitOxlintConfig({ preset: "server" })` in `backend/oxlint.config.mts`, `{ preset: "angular" }` in `frontend/oxlint.config.mts`: the kit's bans, such as Nest, `as` in the backend and `HttpClient` outside `ApiService`, and the relaxations they share; `packages/kitEslintConfig/README.md`); Oxlint parses no templates, so the frontend's `eslint.config.mts` runs angular-eslint's template rules alone (`kitAngularTemplates()`). Oxlint also checks dynamic `import()`s: lazy routes import by alias. Each config says why it adds or relaxes a rule.
- Prettier with organize-imports (the root `.prettierrc`), double quotes.

## Backend

### Modules

The server is `@elvis8899/kit-server` (`packages/kitServer/README.md`): its container, use cases, run hooks, events, errors and HTTP layer; the app plugs in its choices. Each module under `src/modules/` is one value, `export const userModule = defineModule({ name: "user", providers: [...commands, ...queries, ...repositories], uses: [...], routes: userBindings, subscriptions: [...] })` in `<module>.module.ts`, and `appModules` (`app.modules.ts`) lists every one, the infrastructure's `sharedModule` (`shared/shared.module.ts`) included: `createApp` (`app.setup.ts`, over the kit's `serveApi`, which `main.ts` and the e2e specs call) joins their providers in one container, serves their routes and subscribes their subscriptions. What a module takes of another's providers it lists as its `uses` (`moduleBoundaries.unit-spec.ts` holds each class to them); a provider two modules list the same way is one. Inside a module: `commands/<name>.command.ts` and `queries/<name>.query.ts`, `<module>.bindings.ts` (its routes), `domain/` (Zod entities, their rules, errors, events), `database/` (port as abstract class, `real<X>` Prisma repository, `fake<X>` in-memory). Modules use another module's entity, port or providers, never its use cases but through `UseCases` (`useCases.execute(run(X, input))`). The sockets are the `liveUpdates` module.

### Use cases

A use case is one class extending `Command(Input)<R>` or `Query(Input)<R>` (`Query()` for one taking nothing), `R` what it answers (nothing by default for a command). `Input` is the Zod schema of what it takes, beside it with its type (`const Input = z.object({ id: UUID, changes: UserChangesInput }); type Input = z.output<typeof Input>;`): each field the schema that parses it (the request's contract as its input, named for it, never `props`), or `given<T>()` for what it takes as given (an upload). `execute` parses the input before the pipeline runs, a 422 named for the use case otherwise. Every class the container builds declares what its constructor takes after it, `injectable(UpdateUser, [Clock, UserRepository, PasswordHasher])`, checked against the constructor's parameters (no decorators, no reflection); one taking nothing declares nothing. A provider with something to open or close implements `OnInit`/`OnClose` (`PrismaService`, `S3FileStorage`).

A use case defines `protected pipeline(input: Input) { return FPF.pipe(…); }`, plus `protected logged(input: z.input<typeof Input>)` when it logs less than the whole input (never passwords, tokens or file bytes). Its run goes between the app's hooks (`useCaseRunProviders`, `shared/useCaseRuns.providers.ts`, the kit's `useCaseRuntime` with the app's hooks; every container prepares the use cases it builds with them, so neither `createApp` nor the specs wire anything else): the input logged, a command that succeeded audited (`auditedRuns`: who asked, its class name, the record it named, what it logs) and announced to its `afterCommand` subscribers, the run timed in `Metrics` (`timedRuns`), the `UseCaseObserver` told (the specs' checks). A command's runs are named for its class, a query's without `Query`.

**Read `docs/handlerPipelines.md` before writing or changing a use case**: the fp-ts types and operators, the helpers (`given`, `perform(repo).method(…)`, `orFail`/`orConflict`, `allRTE`/`bindAll`, `publishRTE`, `changedRTE`), `createUser` read line by line, and what TypeScript's errors in a pipeline mean. The rules it doesn't relax:

- Import fp-ts from `@elvis8899/kit-server` (`RTE`, `TE`, `O`, `E`, `FPF`), never `fp-ts/*`.
- Inputs are the contract's request schemas (`BookDetails = BookInfoRequest`), plus rules only the backend checks.
- Rules are pure functions in the domain (`registerUser`, `changeBookDetails`, `newRental`, `startRental`); one that refuses returns `Either` (`RTE.chainEitherK`). "Now" is the injected `Clock`'s `now()` (the business day, America/Sao_Paulo, is `today()`) passed into rules, never `new Date()`. A rule concurrent requests could break is checked again by the repository's conditional write.
- The first step to fail is the answer: access checks first, a check that guards a write right before it, lookups that don't need each other in one `bindAll`/`allRTE` (first key wins; `bindAll` refuses to rebind a name the scope has).
- Every write command ends with `changedRTE({ resource, key? })` (or `nothingChangedRTE` on purpose): specs fail one that doesn't (`test/util/runChecks.ts`: kit-server/testing's `changeCheck`).

### Routes

A module's routes are one table, `<module>.bindings.ts`: `bindRoutes("<Swagger tag>", userRoutes, { updateUser: { … }, … })` gives each route of its contract table (`packages/contracts/src/<domain>/routes.ts`) its binding, and every route needs one. A binding holds what Swagger says (`summary`, `description`, `responses` for a status's text), who may call it (`roles: [UserRole.Admin]`, declared by merging into the kit's `BindingOptions` in `auth/checks/bindingOptions.ts`; `public: true` for login and refresh; `rateLimit` for login's attempts, `loginRateLimit.ts`), `headers` sent with the answer (the cover's `Cache-Control`), and its `run: bind(UpdateUser, ({ params: { id }, body }, { user }) => ({ id, changes: body }))`: the use case and how the call becomes its input, typed by both, so a use case answering something else than the route, an input field it doesn't take or a call the route doesn't carry doesn't compile. A query string's parameters are passed by name, never the whole query. An upload's input reads it first (`async (_, request) => ({ upload: await readUpload(request, maxCoverBytes) })`), and a route answering a file's bytes (`content`) gets a `FileContent` from its query. Domain errors are the route's contract's `errors`, never the binding's: a code no error class declares stops the API from starting, and a spec whose use case refuses with a code its route doesn't list fails after the test (`test/util/runChecks.ts`: kit-server/testing's `routeErrorCheck`). Every route passes `AuthCheck` (the token) and `rolesCheck` (the binding's `roles`) first (`createApp`'s `checks`), then the binding's own `checks`; a public one passes none. The health check (`GET /check/status`, `app.healthCheck.ts`) is outside the contracts. There are no controllers; lint refuses `@nestjs/*`, `nestjs-pino` and `reflect-metadata`.

### Errors

`export class XNotFoundException extends domainError(DomainErrorKindEnum.NotFound, "x.notFound", "…") {}` plus a factory, in `domain/x.errors.ts` (`domainError` is the kit's, its code narrowed to the contracts' `errorCodes`, `shared/utils/domain/shared.errors.ts`). The server's error handler (the kit's `errorAnswer`) answers with the kind's status and the `code`; a non-domain refusal is the kit's `HttpError` (`unauthorized()`, `forbidden()`, `unprocessable(…)`, `tooManyRequests(…)`), with the bodies Nest's exceptions had. A new code goes in the contracts' `errorCodes` (`errors.ts`) and in the `errors` of each route that answers it, and needs its `errors.<code>` translation in both languages. A refusal that mustn't log the user out is a `Forbidden` domain error, never a check's `forbidden()` (the frontend logs out on a 403 without a code).

### Events and live updates

A new event goes in its module's `All*Events` tuple, or publishing fails validation (`shared/domainEventPublisher/domainEvent.ts`, which also declares the app's events to the kit's `DomainEvents`). A subscriber is `onDomainEvent(KEY, Subscriber, (subscriber, payload) => …)` in its module's `subscriptions` (`AddFirstBookItemSubscriber`, which runs a command through `UseCases`); `afterCommand(X, Subscriber, …)` hears a command that succeeded. `changedRTE` reaches the browsers through `SocketGateway` (the `liveUpdates` module; Socket.IO at `/v1/socket.io`); a new resource goes in the contracts' `Resource` and the frontend's `RESOURCE`.

### Consistency

- A save touching several records is one `transactionTask(this.prisma, async (tx) => …)`; a conditional write is `ensureWritten(await tx.x.updateMany({ where: { id, …what was read } }), xChangedException)` or a `deleteMany`/`updateMany` whose count decides.
- A fake does what its Prisma repository does, refusals and what a save keeps included; a fake whose Prisma repository writes another module's rows writes through that module's fake (`FakeBookRentalRepository` → `FakeBookInfoRepository`).
- Files go through `FileStorage` (`shared/storage/`, a private S3 bucket): read uploads with `readUpload(request, maxBytes)`, take the type from the bytes (`fileTypeOf`), store the file before the row points to it (`removeUnsavedRTE` if the write fails, `removeUnusedRTE` for one nothing points to). Book covers are the model.
- Money is reais to the centavo in the API (`Money`) and centavos in the database (`priceColumn.ts`).
- User responses go through `toUserResponse`, so `password` and `tokenVersion` never leave.

### Database

One schema file per module in `prisma/schema/`; the client is `@db/generated/client`. A data change SQL can express goes in its migration (`--create-only`, then the `UPDATE`); for changes the running app mustn't notice: expand, switch the code, drop later.

### Auth

Every route needs a token except `POST /v1/login`, `POST /v1/refresh` and `GET /check/status`; `routeProtection.e2e-spec.ts` fails otherwise (a new public route goes in its `publicRoutes`). Tokens carry the user's `tokenVersion` (`ver`); refresh tokens are single-use. Logout, deactivation and a change of password, email or role call `UserRepository.revokeTokens`, which in one write increments the version (ending the refresh tokens) and stores a `TokenRevocation` (the user's id, the new version, expiring with the access tokens it refuses, purged on the next revocation) that `AuthCheck` and the socket handshake read by primary key on every request, so access tokens end at once too.

- Accounts are deactivated, not only deleted: `UserRepository.deactivate`/`reactivate` write `active` alone (`save` keeps it, as it keeps `tokenVersion` and `lastAccessAt`), so a concurrent edit can't undo them. A deactivated account can't log in (`auth.accountDeactivated`, told after the right password) or refresh, and nobody deactivates their own (`user.deactivateSelf`).
- Login and every refresh record `lastAccessAt` (`recordAccess`); login also re-hashes a password whose hash is weaker than new ones (`PasswordHasher.needsRehash`).

### Tests

- Vitest with globals, run on Bun (`bun --bun vitest`; Vite strips the types with `tsconfig.json`'s settings and resolves its aliases, as Bun does for the API); `backend/bunfig.toml` turns off Bun's own `.env` loading, so the settings come from the environment, the scripts' `--env-file` and `dotenv.ts` as before. Bun's coverage counts a default value that never applies (`= {}`, a destructuring's `= 0`) as an untaken branch; files in `test/modules/<module>/`: `*.unit-spec.ts` (use cases with fakes), `*.inte-spec.ts` (Prisma), `*.e2e-spec.ts` (`createApp` + supertest). Files aren't isolated: never leave `vi.mock`, timers or `process.env` changed.
- Unit: `const ctx = useHandlerModule({ providers: [CreateUser] }, (get) => ({ handler: get(CreateUser), users: get(UserRepository) }))`, then `ctx.handler.execute({ user })` (a container with the app's run providers and the fakes; `init: true` runs the providers' `onInit`, `subscriptions` subscribes those given). Repositories are fakes, the clock is `FakeClock` (2026-10-21 12:00 UTC), files and the audit are in memory (`get(FakeFileStorage)`, `get(FakeAuditLog)`).
- E2E: `const e2e = useE2eApp({ authCheck, resetEachTest: true })` with `MockAuthCheckBuilder` (it replaces `AuthCheck`; an admin; `.withRole(…)`); `resetEachTest` empties the database and resets the check before each test. `contractRoutes.e2e-spec.ts` checks the app serves and documents every route of the contracts' tables and provides every use case. Then `e2e.http()`, `e2e.prisma`, `e2e.get(…)`. Bodies are read with the route's contract (`await bodyOf(AuditEntryPage, e2e.http().get(url))`, so a spec checks the API sends what it promises), a status alone with supertest's `.expect(HttpStatus.OK)`; `test/util/responseBodies.ts` holds what no contract describes (`ErrorBody`, `errorOf`).
- Each port has one contract (`<x>Repository.contract.ts`), run on the fake by `fake<X>.repository.unit-spec.ts` and on Prisma by `real<X>.repository.inte-spec.ts`. Cases seed through ports and state what the port promises.
- Builders in `test/dataBuilders/` and next to each module's specs; ids from `createTestId(TableNameEnum.X, n)`; `resetDatabase(prisma)` in `beforeEach` outside e2e specs. A rule's `Either` is read with `leftOf(result)` (`test/util/either.ts`).
- Reads that don't depend on each other run at once: one `expect(await Promise.all([…])).toEqual([…])` when every check compares whole values, otherwise `const [stock, lines] = await executeTasks(ctx.x.findStock(id), ctx.x.findLines(id))` with an expect per value; rows of one table seed with `executeTasks(save(a), save(b))`. Writes stay one after another.
- `domainErrors.unit-spec.ts` checks every module's `*.errors.ts` against its declaration (kind and code, a readable message, factories, one class per code), so a new error needs no case of its own.
- The checks of the kit's promises are `@elvis8899/kit-server/testing`'s (its README), which the specs call: every use case's run (`runChecks` in `test/util/runChecks.ts`, given to every container by the harnesses and failing a test in the setup file `runChecks.setup.ts`), the routes and use cases served (`contractRoutes.e2e-spec.ts`), the errors (`domainErrors.unit-spec.ts`), the modules' `uses` (`moduleBoundaries.unit-spec.ts`), and a route check's spec (`boundRoute`, `checkedRequest`, `passes`).
- Each worker gets its own database and bucket. A `DATABASE_URL` already set wins over `.env.test`, so a worktree can test on its own `library-test-<name>` template (`bun run test:migrate` first); names without `test` are refused.

## Frontend

- `pages/<feature>/` are lazy route groups with their model (aliases of the contracts' types) and `<feature>.http.service.ts` (spec pins each URL and method), whose methods call `@elvis8899/kit-angular`'s `ApiService` by method and path (`api.put("bookInfos/:id", { params: { id }, body })`, `api.download` for a GET file and `api.downloadPost` for a file made from what's posted, `upload` for multipart), typed by the contracts' routes, which `src/app/apiRoutes.d.ts` registers (`ApiRegister`); lint refuses `HttpClient` elsewhere. A call answers an `ApiCall` whose type carries its route's error codes, so `detailsOf(error, call, code)` takes only those; a spec mocking a service answers with the testing kit's `apiCall(of(x))`. The interceptors are the kit's, with this app's token, refresh, login page and texts as options (`shared/interceptors/apiInterceptors.ts`). Access is `data: { roles }`, checked by `permission.guard.ts`; `pages.routes.spec.ts` covers each role. The sidebar is `navMenuItems.ts` (related pages share a `group`).
- Zoneless and OnPush: template state is signals (`signal`, `computed`, `input()`, `toSignal`); requests stay RxJS; unsubscribe with `takeUntilDestroyed()`.
- Use the shared building blocks: `app-page-header`, `app-form-card`, `customizedTable` + `PaginatedDataSource`, `ConfirmDialog.confirm()` for destructive actions, `injectSaving(log)` for every save (the kit's: one at a time, the API's message on failure through `ErrorNotifier`, which `app.config.ts` and `testSetup.ts` make the `NotificationService`), `app-dialog-actions`/`[appBusy]`, `app-row-actions`, `*appLoaded` with `loading(log)` (and `reloaded([liveUpdates.changes(RESOURCE.X), reload], () => request, log, notify)` for a load made again on each trigger), `app-report-table`, `app-suggestions`, `img[appAuthSrc]` for files behind the token, `detailsOf(error, call, code)` and `isChangedMeanwhile(error)` (the kit's), `canDeactivate: [unsavedChangesGuard]` for forms (`HasUnsavedChanges`), `offered(entries, chosen)` for pickers, `readPreference`/`writePreference` for per-browser choices, `printDocument`, `pastedRows`, `[appTemplateContext]` and `*matCellDef="let row; dataSource: data"` for typed templates (`[appBusy]` from `@elvis8899/kit-angular/material`; `img[appAuthSrc]`, `offered`, `pastedRows`, `injectListLimit`, `injectIsSmallScreen`, the typed-template directives and `Logger` from `@elvis8899/kit-angular`). Messages go through `NotificationService` (`success`/`error` take keys, `errorMessage` translated text).
- Translations: pt-BR is the source. Core texts are in `pt-BR.ts`; a page's namespace goes in `pages.pt-BR.ts`; the en-US files have the same shape. Templates use `"x.y" | translate`, code passes `t("x.y")`. `translationKeys.spec.ts` fails on unknown, unused or misplaced keys and missing `errors.<code>`.
- Styles: colors from `--mat-sys-*`, spacing from `--space-1`…`--space-6`, small screens below 768px (`injectIsSmallScreen()`, fewer list `[columns]`). An `@if` isn't projected into a named slot by itself: wrap it (`<ng-container pageActions>`).
- Specs use `@elvis8899/kit-angular-testing` (`packages/kitAngularTesting/README.md`): `createComponentFactory`, `mocks: […]`, Spectator's API on TestBed, with `HttpTestingController`; its actions and `detectChanges()` also tick the app, so effects run and overlays render. Its DOM matchers are registered and `ErrorNotifier` provided by `testSetup.ts` (`expect.extend(domMatchers)`, `defineGlobalsInjections`); `toHaveText` is the whole text (spaces collapsed), `toContainText` a part. Specs share a DOM: undo global changes (prototype spies, `vi.stubGlobal`); block storage with `blockStorage()`.

## Contracts

Only Zod (no server code, fp-ts or Prisma). Moments are `Timestamp` (ISO on the wire, `Date` in the backend). A domain is `values.ts` (enums as `as const` objects and shared rules, no Zod, since the frontend bundles them), `schemas.ts` (requests and responses, named with `contract(schema, { id })`; exported types are `z.input`) and `routes.ts` (its module's routes, kit-routes' `route.get("users/:id", { answers: UserResponse, errors: ["user.notFound"] })`, every table in `apiRouteTables` and `ApiRoutes` in `apiRoutes.ts`). The wire's building blocks are `@elvis8899/kit-routes`'s, which `index.ts` exports with the app's (`contract`, `Timestamp`, `page`, `PageQuery`, `optionalParam`, `QueryString`, `Sent`, `ApiErrorBody`; an error code's `details` are its `ErrorDetailsOf`, which `errors.ts` extends by declaration merging). Shared: `common.ts` (`Id`, `BusinessDate`, `YearMonth`, `Created`), `dates.ts` (business days: `businessDateOf`, `addDays`), `errors.ts`, `files.ts`, `liveUpdates.ts`, `text.ts`. There are no DTO classes: a shape is written once, here, and a backend view's type is its contract's (`toBookRentalResponse(…): Sent<typeof BookRentalContract>`), never a copy of its fields. 100% coverage (`bun run test` in the package).

## Adding a feature

Copy `user` (plain CRUD) or the lending example (`book` for files, `rental` for atomic writes). Backend: the Prisma schema and migration, a `TableNameEnum` entry; entity, rules, errors (with codes and spec cases) and events; port, Prisma repository and fake, bound in the module and in `test/util/handlerModule.ts`; contracts (schemas and the domain's `routes.ts`, joined in `apiRouteTables`) with their spec; use cases and their bindings (`bun run scaffold`); the module in `app.modules.ts`; specs at 100%. Frontend: model and http service (over `ApiService`) with spec, routes with `data: { roles }` and `pages.routes.spec.ts` cases, the sidebar entry, texts in both languages.

## CI and deployment

`.github/workflows/kit.yml`, the one workflow, CI (pushes and PRs to `main`; the file's name is the one npm trusts to publish the kit; its jobs share `.github/actions/setup`): the kit's format, type check and tests, and on `main`, once everything passes, the release of the pushed changesets (versioned before the checks, committed to main as "Version the kit", then published: `packages/README.md`); backend migrations, build and `test:cov` against Postgres and SeaweedFS; frontend lint, Stylelint, tests and build; coverage badges; on pushes, a `deploy` job that hands the commit to the server's deploy hook (skipped while `DEPLOY_URL` is unset). Production is one Docker host (`.docker/docker-compose.yml`, `make dockerDeploy`); the README's "Deploying" section has the setup, settings and monitoring. Only nginx is public; Swagger is public on purpose.
