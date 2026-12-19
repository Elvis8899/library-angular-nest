# @elvis8899/kit-server

## 0.9.0

### Minor Changes

- 2db24e6: A guard against a save over someone else's change (kit-server's README, "Edits over someone else's change"). `editGuard({ changed })`, made once with the app's error, gives `editedForm(Request)<Record>({ … })`, the fields an edit form covers, whose `fingerprint` the record's answer carries and whose `guard` refuses a save when they're no longer what the form opened; `takeAsRead`, for the write that takes the row only as read, and `ifAsRead` for its fake. kit-routes' `editFingerprint` and `editQuery` carry the fingerprint; `editGuardCases` and `savedAsReadProblems` (`/testing`) and kit-angular-testing's `expectStaysWhenRefused` are its specs. Nothing changes for an app that doesn't use it.

  An app bringing the guard to screens people have open takes their saves without a fingerprint for one deploy: `acceptMissing: true` and `editQuery(…).partial()`, both gone in the next. An app with the same guard of its own keeps the fingerprints its open tabs hold: what's hashed is the same. It deletes its copy, makes its guard from `editGuard`, and:

  - `guardIn(opened, before, recordOf)` is `guard(opened, before, recordOf)`;
  - `ifAsRead` takes the revision held, `this.rows.get(id)?.updatedAt`, not the row;
  - a form that doesn't cover its request doesn't load, so a spec that checks it goes.

### Patch Changes

- Updated dependencies [2db24e6]
  - @elvis8899/kit-routes@0.9.0

## 0.8.0

### Patch Changes

- @elvis8899/kit-routes@0.8.0

## 0.7.0

### Minor Changes

- 4910720: Files an API makes (the README's "CSV and PDF"):

  - `csvFile(rows)` and `csvDay(day)`: a CSV that Excel in Portuguese opens as it is. What people typed never runs as a formula in it;
  - `@elvis8899/kit-server/pdf`, with the optional peer `pdfmake` (`^0.3.15`, and `@types/pdfmake` for its types): `PdfRenderer`, a document's definition as a PDF's bytes, which reads nothing but its fonts.

### Patch Changes

- 0123015: - `serveApi({ secretPages: ["/invites/:token"] })` names the app's pages whose address holds a secret: the request log hides their parameters in `Referer`, however short. Without it, as before, only segments of 16 characters or more are;
  - `@elvis8899/kit-server/audit` exports `auditEntryOf`, what a command's entry is made of, and its `AuditedCommand`;
  - the README's `ClaimCheck` example compiles: a header may be a list.
- @elvis8899/kit-routes@0.7.0

## 0.6.1

### Patch Changes

- f4cb194: `removeUnusedRTE` and `removeUnsavedRTE` log the key of a file they couldn't remove ("File left in the storage"), so it can be removed by hand.
- bca77a0: A route's body that may be left out works on both sides:

  - kit-server: `body: Named.optional()` (or `.prefault(…)`, `.default(…)`) no longer stops the API from starting; the document refers to `Named`, and says the body isn't required, as it now does for a contract that is itself optional;
  - kit-routes: `RouteRequest`'s `body` is optional then, so kit-angular's `ApiService` takes the call with no request, `api.post("items/renames")`, as `e2eClient` did.

- Updated dependencies [bca77a0]
  - @elvis8899/kit-routes@0.6.1

## 0.6.0

### Minor Changes

- f19f0b2: Who changed what, in a new entry, `/audit`: `AuditLog` (the port: `record`, `findPage`), `MemoryAuditLog` for the specs, `auditedRuns` (the run hook, with the `unaudited` commands' names), `keepRequester` (`serveApi`'s `onChecked`), `identifyRequester` (a login's account) and `noteForAudit` (what a run learned and its input doesn't say). `/prisma` gains `PrismaAuditLog`, which an app's adapter extends naming its model. An app whose entries name more than the record (a section) gives its schema to both adapters, which filter by it too.

  An app deletes its own copy, its `declare module "@fastify/request-context"` of `requesterId` and `auditNote` included, and imports these (README, "Audit"). The table and its rows stay as they are.

- e1050b4: `/testing` gains the two checks of an app's sources against its database, each answering its problems, none when the app holds:

  - `uniqueIndexProblems({ migrations, sources, unbreakable, names })`: every unique index the migrations leave (partial ones, constraints, drops and renames included) is mapped to its domain error or listed with why no write breaks it, and every index the sources name exists.
  - `moduleSeamProblems({ modules, schema, owners, allowed, … })`: no module imports another's repository port, names another's table on a Prisma client, or imports a module that imports it back. Exceptions say why, and one nothing needs any more is a problem.

  An app with its own `uniqueIndexes` and `moduleSeams` specs replaces their bodies with these (README, "The sources and the database").

- 066ee44: The small pieces every app copied: `DateType` and `BaseDateEntity` (an entity's moments), `toDbDate`, `fromDbDate` and `DbDateColumn` (a `@db.Date` column as its day), `monthDays`, `dayStartIn(timeZone)` (the instant a day starts, daylight saving included), `PageRequestSchema`, `PageRequest` and `PaginatedQueryParams` (a page's query as its rows' window), `parseTrustProxy` (`serveApi`'s `trustProxy` from the environment), and in `/prisma` `rowsOf` (a raw query's rows checked by their schema). An app imports them instead of its own, under the same names.
- 1453642: The files users upload, in two new entries. `/storage` has the port `FileStorage` (`put`, `get`, `remove`), `MemoryFileStorage` for the specs, `fileTypeOf` (the type from the bytes), `cleanFileName`, `fileExtensions`, and `removeUnsavedRTE` and `removeUnusedRTE` for a row's file. `/storage/s3` has `S3FileStorage` over an S3-compatible bucket (`s3BucketOf(s3Settings(process.env))`), with `keyOf` for an app that keeps each tenant's files apart and `onRequest` for its metrics, and `emptyBucket` and `deleteBucket` for the specs. Only `/storage/s3` needs `@aws-sdk/client-s3`, an optional peer.

  An app with its own copy deletes it, imports these and provides `FileStorage` with a factory (README, "File storage"). A stored file's type is `mimeType`, as a `content` route's answer.

- 00cc50c: Prometheus' metrics, in a new entry, `/metrics` (`prom-client` becomes an optional peer, only for it): `Metrics` (requests by route and status, use cases by outcome, the 5xx and the conflicts as totals there at 0 from the start, `watched` outcomes at 0 too, and `counter` for what an app counts of its own), `timedRuns` (the run hook), `observeRequests` (`serveApi`'s `setup`), `storageRequests` (`S3FileStorage`'s `onRequest`) and `serveMetrics` (`GET /metrics` on its own port, the process' metrics included). `/testing` gains `useCaseRuns` and `requestsTo`, which read what was counted.

  The names and labels are those of the apps' own copies, so their dashboards and alerts stay as they are. An app deletes its copy, provides `Metrics` and calls `serveMetrics(metrics, { port, host })` where it started its own server (README, "Metrics").

- 62afb35: The request log never holds a credential. `serveApi` printed each request's headers and address as they came, so the log held every `Authorization` token and the tokens in links (`invites/:token`, `?access_token=`, the page in `Referer`). They are now `[Redacted]`, whichever pino-http the app passes: headers, query parameters and path parameters named as credentials, values that are a bearer token or a JWT, and the long opaque parts of `Referer` and of a path no route matches. `serveApi({ secretNames })` adds an app's own names; nothing takes one away.

  `createAppLog({ name, level, pretty })` is the app's one log: `requestLog` for `serveApi`, and `logger`, the container's `Logger`. It's built when first used, and each line carries the app's `name`, which the apps' own settings dropped.

  An app gets the hiding by upgrading. To use `createAppLog`, it deletes its `logger.config.ts` and `httpLogger.ts` (with any `redact` of its own, and the `requestId` merged into `http`'s `IncomingMessage`, which nothing reads), writes `export const appLog = createAppLog({ name: appInfo.name, level, pretty })` from its environment, and gives `appLog.logger` to the `Logger` provider and `appLog.requestLog` to `serveApi`. The kit now loads `pino` and `pino-http` itself, its peers as before. A log query that reads a route's `:token`, or a record's id from `Referer`, finds `[Redacted]`.

- 855b949: A refresh is one call, a session can end by itself, and the refresh sessions' stores only store.

  - `Sessions.refresh(token, { find, mayRefresh, account })` replaces `refreshClaims` and `rotate`. It checks the token, finds its account, asks whether it may refresh, rotates the session and answers `{ user, tokens, sid, replayed }`, `replayed` when the token was the one the last refresh had just replaced.
  - `RefreshSessionStore.rotate` answers `"rotated" | "replayed" | "refused"` instead of a boolean.
  - `PrismaRefreshSessions` (`/prisma`) is that store over an app's Prisma model. `MemoryRefreshSessions` gains `held()`.
  - `Sessions.end({ sub, sid })` ends the session an access token names, its login's others going on: logging out of one device. Its refresh tokens are refused for good, its access tokens at once (after a restart of the API, only once they expire, `accessTokenTtl` at most), and its sockets close. Logging out everywhere is as before: the app's write that moves both versions, then `AccessVersions.ended([userId])`.

  Breaks, and what an app changes:

  - Its refresh command calls `this.sessions.refresh(refreshToken, { find: this.users.findById, mayRefresh: (user) => user.active, account: sessionAccountOf })`, a pipeline's step as it is (no `perform`), instead of `refreshClaims`, its own lookup and `rotate`. An audit note of a replay moves there, from `replayed`.
  - Its database adapter becomes `class RealRefreshSessionRepository extends PrismaRefreshSessions { constructor(prisma: PrismaService) { super(() => prisma.refreshSession); } }`. Any other `RefreshSessionStore` answers the three outcomes.
  - Its fake store goes, for `MemoryRefreshSessions` in the port binding and the specs.
  - Gone from `/sessions`: `rotatedSession`, `rotationUpdates` and `RefreshClaims`, now the stores' and the sessions' own.
  - A port suite expects the outcomes instead of true and false.
  - An app that listens with `AccessVersions.watch` itself reads the change's new `only`, the one session that ended.

- 8defc2a: `e2eClient` (`/testing`) fails a call whose answer has a field its route's contract doesn't: `GET users/:id answers fields its contract doesn't have: password`. The API sends what a use case answers unfiltered and a contract drops what it doesn't know, so an internal field added to an answer went out with every spec passing. Nested objects, lists, records, unions (held to the option that fits best), intersections, codecs and transforms are read; `z.unknown()` and loose objects take anything.

  An app whose answers already carry more fails its e2e specs after the upgrade. To find them all in one run, pass `onExtraFields: (found) => appendFileSync("extraFields.txt", found + "\n")` to `e2eClient`, run the e2e specs and read `sort -u extraFields.txt`; leave each field out of the answer or add it to the contract, then take the option away (README, "Finding every extra field").

### Patch Changes

- eff8a44: `AccessVersions` no longer lets a slow read put back a version a write replaced. For a login not held yet (after the API restarts), a request's check that started reading before a deactivation, a logout or a new password, and answered after it, held the old version again, so the revoked access tokens passed until they expired or another token of that login was checked. Reads now count in the order they started: what a later one found stays, a deleted login included. An app changes nothing.
- @elvis8899/kit-routes@0.6.0

## 0.5.0

### Minor Changes

- 77cf4f1: `ClaimCheck`, the app's own check of an access token's claims against what sent it, which every request's check and every socket's handshake ask alike: `sessionProviders({ …, claimCheck: SchoolClaims })`, a class the container builds with the app's providers (bound as `ClaimCheck`), whose `accepts(claims, { headers })` answers whether the token may open this host. It runs after the token verifies and before its access version is read; false refuses the token as an invalid one, an uncoded 401 (the handshake refused), as before.

  ```ts
  export class SchoolClaims extends ClaimCheck<AuthClaims> {
    constructor(private readonly schools: SchoolResolver) {
      super();
    }
    async accepts(claims: AuthClaims & AccessClaims, { headers }: ClaimRequest) {
      const school = await this.schools.schoolFor(headers.host);
      return O.isSome(school) && claims.sch === school.value.id;
    }
  }
  injectable(SchoolClaims, [SchoolResolver]);
  ```

  `Sessions.verifyAccess(token, request?)` and `Sessions.handshake(auth, request?)` take what sent the token (`ClaimRequest`, its `headers`: Fastify's request, or Socket.IO's `socket.handshake`), which `AccessTokenCheck` passes itself. Without a `claimCheck` nothing changes; with one, a call that gives no request is checked against no headers.

  Quintal: `SchoolClaims` in place of `schoolCheck` (drop it from `createApp`'s `checks`) and of the gateway's `authenticate` wrapper, which calls `this.sessions.handshake(socket.handshake.auth, socket.handshake)` and keeps the claims' `sch`; the auth module's `uses` gain `SchoolResolver`.

- 77cf4f1: `SessionHandshake<Claims>`, what a socket gateway asks of `Sessions`, typed by the app's claims: `constructor(private readonly sessions: SessionHandshake<RequestJWTPayload>, …)`, still `injectable(SocketGateway, [Sessions, …])`. `Sessions.handshake`'s own type is generic, which nothing but a cast stood in for; this one a spec gives as `{ handshake: vi.fn(() => Promise.resolve(claims)) }`. The open sockets the same way, as `Pick<SocketSessions, "opened" | "closed">`.

  The apps' gateway specs drop `FPF.unsafeCoerce<object, Sessions>(…)` and `FPF.unsafeCoerce<…, SocketSessions>(…)`, and the gateways call `handshake(auth)` without its type argument.

- 77cf4f1: `MemoryRefreshSessions`, the refresh sessions in memory, is exported from `@elvis8899/kit-server/sessions`, so an app's port binding in `src/` names it as its fake: `portBinding({ port: RefreshSessionStore, real: RealRefreshSessionRepository, fake: MemoryRefreshSessions })`. `/testing` still exports it, the same class.

  An app that kept its own fake over `rotatedSession` (a `FakeRefreshSessionRepository` on `FakeRows`, with its own row schema) deletes it and names the kit's in its `refreshSession.ports.ts`; its specs read the sessions with `get(MemoryRefreshSessions)` and `find(id)`. An app that bound the store by hand in its harnesses (the seed's `handlerModule.ts` and `repositorySuite.ts`) declares the port binding instead, and the harnesses find it with the others.

- 77cf4f1: A message to a login's tabs can leave one session out. `SocketSessions.opened(socket, claims)` joins the socket to its login's room and its session's (`sessionRoomsOf(claims)`: `userRoom(sub)`, `user:<id>`, and `sessionRoom(sid)`, `session:<sid>`, when the token carries one), when the socket has a `join` (Socket.IO's does; `SessionSocket.join` is optional, so a socket without rooms joins none). `toUsers(server, userIds, { except })` sends to the logins' rooms but the spared session's (`server.to(…).except(…)`, any server of that shape), and answers undefined for no logins, where Socket.IO's `to([])` would send to everyone.

  That is where `sessionProviders`' `announce` goes: carry `change.except?.sid` in the app's event, and its subscriber sends `toUsers(server, userIds, { except: { sid } })?.emit("access.changed")`, so every tab hears it but the one whose answer carries its new tokens.

  Grupo Terra: `socketRooms.ts`' `userRoom` and `sessionRoom` and their `join` in `handleConnection` go (the kit joins them), and `handleAccessChanged` sends with `toUsers(this.server, userIds, { except: { sid: spared } })?.emit(ACCESS_CHANGED)`, without its own empty-list guard. Its rooms keep their names.

### Patch Changes

- 77cf4f1: Docs:

  - Announce `ended` as well as `accessChanged` (`announce: (userIds, { except }) => accessChanged(userIds, except?.sid)`): a tab still on a frontend from before the sockets closed hears of an ended session only from the event, refreshes, is refused and shows its re-login at once. The 0.4.0 notes that offered announcing only `accessChanged` are corrected.
  - `AccessVersionStore.versionsOf` reads across tenants: a socket's handshake has no request context, so an app whose client scopes reads by tenant reads the versions outside that scope.
  - The `findPortBindings` and `moduleExports` examples give their template `import()` a `/* @vite-ignore */` comment, which Vite (Vitest) otherwise warns about.
  - `attemptLimit`'s counters are keyed `name:ip:fields…`, each field lowercased, and `name:ip` without key fields.

- Updated dependencies [77cf4f1]
  - @elvis8899/kit-routes@0.5.0

## 0.4.0

### Minor Changes

- 0f7f99e: How a client names a route, by its method and path, is kit-routes' (README, "Addressing"), for both tiers: `RouteMap`, `PathOf<M, Routes, Content?>` (the JSON routes' paths with a method; `true` keeps those answering a file's bytes, for a refusal), `ContentPathOf<M, Routes>`, `RouteAt<M, P, Routes>`, `IsContent<R>` and `CallRequestOf<R, FileT>` (a route's request, an upload's file as the client holds one). kit-angular's `PathOf`, `ContentPathOf`, `RouteAt` and `CallRequest` are now those, over the registered routes by default: nothing changes for an app.

  `@elvis8899/kit-server/testing` gains `e2eClient(tables, http, { prefix })`, the typed client an app's e2e specs call its routes with, from Grupo Terra's `e2eApi.ts`: `api.get | post | put | delete(path, request?, { headers }?)` name a route as `ApiService` does, expect its status (201, 204 or 200) and answer its body read with the route's contract; `api.download` and `api.downloadPost` answer a `content` route's bytes (`FileAnswer`: `type`, `disposition?`, `bytes`); `refusal.*` make the same calls expecting a refusal (`Refusal`: `status`, `code?`, `details?`), its code typed by the route's `errors`. It takes the HTTP agent as a shape (`E2eAgent`, which supertest's `request(server)` fits), so `/testing` still imports no test runner and no agent. Like `ApiService`, it leaves out a query parameter that is null or blank, besides undefined, and sends a `Date` as its ISO text; an upload's file is `{ name, bytes }`.

  To migrate an app's e2e specs:

  - `test/util/e2eApp.ts`: `const http = () => request(app.server)`, and the app's value spreads `...e2eClient(apiRouteTables, http, { prefix: apiPrefix })` beside `http` (its interface `extends E2eClient<ApiRoutes>`).
  - Grupo Terra: delete `test/util/e2eApi.ts` (its types and its client) and import `E2eClient` instead of `E2eApi`/`E2eRefusal`; the calls stay as they are (`e2e.api.*`, `e2e.refusal.*`, `e2e.api.download`). `Refusal.code` is now typed by its route, which `toEqual` doesn't check: a spec comparing `refusal.code` with `===` against a code its route doesn't list no longer compiles, and should list it in the route or expect what the route answers. A spec sending a blank query parameter to test the API's reading of it goes through `e2e.http()`. `UploadFile`, `FileAnswer`, `CallOptions` and `Refusal` come from `@elvis8899/kit-server/testing`.
  - Quintal Mágico and others on `e2e.http()` with `bodyOf(Contract, …)`: adopt it spec by spec, `await e2e.api.get("albums/:id", { params: { id } })` for `bodyOf(Album, e2e.http().get(url))`, `e2e.refusal.*` for a status and code; keep `e2e.http()` for a body the contract refuses, a raw body and paths outside the contracts.

- 6cec494: Repository ports and the Prisma helpers, which Grupo Terra and Quintal Mágico had each copied (README, "Repositories" and "Prisma").

  - In the main entry: `portBindings(DatabaseToken)`, generic over the app's database token, gives `portBinding({ port, real, fake, reads?, exported? })`, `repositoryOf`, `readsOf` (one provider per binding, whichever module lists it) and `exportedOf`; `FakeRows` (a fake's rows: `given`, `held`, `read`, `readById`, `first`, `pageOf`, `saveRow`); `uniqueKeys` with `clashOf`, `ensureFree`, `repeatedKey`, `afterWrite` and `scoped`; `validateRows`, `validateMaybeRow`, `loadPage`, `Paginated`, `PageWindow`, `RowValidator`; `UnknownException` and `unknownException` (a 500 coded `unknown`, its cause kept, its text in pt-BR and en-US).
  - `@elvis8899/kit-server/prisma`, a fourth entry point: `prismaTasks`, `rowReads`, `transactionTask` (its `tx` the client's own, `TransactionOf<Db>`) and `ensureWritten`, `mapUniqueViolations`, `indexesOf`, `violatedUniqueIndex`, `mapForeignKeyViolation`, `rethrowConflicts` (any mapping, unique or foreign key, rethrown inside a transaction), the `WritesSide`, `Written` and `Refusable` types. They read the shapes of Prisma 7's client and errors (its pg adapter's), never import Prisma: the kit takes no Prisma dependency, not even a peer one, and a client extended with `$extends` (a per-tenant scope) works as the generated one.
  - In `/testing`: `findPortBindings({ dir, pattern, load })` (every binding the app's `*.ports.ts` export), `fakeProviders(bindings)` and `realProviders(bindings)` (each port, its Reads and what it exports, bound to its fake or to its database repository), `workerDatabaseUrl(base, run, worker)`, and `resetDatabase(db, models)` (every model's table emptied: a test helper, so not on `/prisma`, which production code imports; structural, no Prisma import).

  To migrate an app's backend:

  - `shared/utils/database/portBinding.ts` becomes `export const { portBinding, repositoryOf, readsOf, exportedOf } = portBindings(PrismaService);`, so the `*.ports.ts` files and modules keep their imports.
  - Delete `fakeRows.base.ts`, `paginated.ts`, `unknownException.ts`, `uniqueViolation.ts`, `moduleWrites.ts`, `prismaTasks.ts`, `rowReads.ts`, `rowValidation.ts`, `transaction.ts` (`shared/utils/database/`) and `shared/utils/domain/uniqueKeys.ts`, and import their names from `@elvis8899/kit-server` (`FakeRows`, `Paginated`, `unknownException`, `uniqueKeys` and its functions, `validateRows`, `loadPage`…) or `@elvis8899/kit-server/prisma` (the rest). A paging parameter typed `PaginatedQueryParams` still fits: the kit's helpers take its `PageWindow`.
  - `test/util/portBindings.ts`: `findPortBindings({ dir: "src/modules", pattern: /^\w+\/database\/\w+\.ports\.ts$/, load: (path) => import(`@modules/${path}`) })`, kept in a promise per worker. The handler container's fakes are `...fakeProviders(await portBindings())`, the port suites' real side `new Container([PrismaService, ...realProviders(await portBindings())])`. `test/util/resetDatabase.ts` calls `/testing`'s `resetDatabase(prisma, Object.values(Prisma.ModelName))` (and seeds what every test needs after it); `workerDatabase.ts` goes, for `workerDatabaseUrl` from `/testing`.
  - Delete the specs of the moved helpers (`fakeRows`, `uniqueKeys`, `uniqueViolation`, `prismaTasks`, `rowReads`, the transaction's and `rethrowConflicts`' cases): the kit's own cover them.

- 4830ee9: Use cases run without wiring: every `Container` prepares the use cases it builds with their run, so `serveApi` and `new Container(…)` no longer take a `prepare` option, and nothing else is ever prepared. `useCaseRuntime([tokens], (...deps, { events }) => hooks)` gives what the runs take besides the app's logger, publisher and clock: `UseCases`, a silent `UseCaseObserver`, the UUIDs and the `RunHooks`, the app's made from the tokens given plus the publisher, then `observedRuns(observer)`, which the runtime adds last itself, so the specs' run checks see every run whatever the app's hooks are. A use case built outside a container fails with "X runs only once a container built it".

  Breaking: the package's index exports what an app uses, grouped by what it does (modules and the container; use cases, runs and hooks; a pipeline's steps; events; errors; HTTP; infrastructure), no longer every file's internals. Gone from it: `registerRoutes`, `RouteServices`, `inlineDisposition`, `openApiDocument`, `operationOf`, `errorBodySchema`, `DocumentOptions`, `errorsByStatus`, `errorEntry`, `StatusErrors`, `answerError`, `kindOfCode`, `commandDoneKey`, `dayIn`, `loggerOnRightR`, `summaryOf` and `logRequests` (`serveApi` writes the document and registers the routes and the request logs itself), and `preparation`, `Preparation`, `useCaseRunContext`, `useCaseProviders` and `uuidProviders` (what `useCaseRuntime` and every container do). The OpenAPI document no longer uses kit-routes' `contractRef`, `contractList` and `contractQuery`. Comments no longer describe Nest or io-ts, and the README installs with `bun add`.

  To migrate an app:

  - `shared/useCaseRuns.providers.ts`: replace `appRunHooks`, `useCaseProviders`, `uuidProviders` and `useCasePreparations` with `...useCaseRuntime([AuditLog, Metrics], (auditLog, metrics, { events }) => [logReceived, auditedRuns(auditLog), announcedRuns(events), timedRuns(metrics)])` beside the logger, metrics and publisher providers: no `observedRuns`, which the runtime adds.
  - Delete `appPreparations` (`app.modules.ts`) and `prepare: appPreparations` (`app.setup.ts`), and `prepare: useCasePreparations` from the specs' containers (`test/util/handlerModule.ts`, a container spec).
  - A spec of the hooks that lists `observedRuns(observer)` itself (a `useCase.unit-spec.ts` building `RunHooks` by hand) keeps it: `observedRuns` and `UseCaseObserver` stay exported.
  - A spec asserting the old "runs only once built by a container that prepares use cases (useCaseRunContext)" message expects "runs only once a container built it".

- 02569b2: `@elvis8899/kit-server/sessions`, a third entry point: a login's tokens from its first to its last, in one session model, the one each app had copied (README, "Sessions"). Refresh sessions whose tokens are single-use, the one a refresh just replaced accepted again for a minute (`refreshGraceMs`), so a refresh whose answer was lost no longer logs the user out; access tokens carrying the account's access version (`av`), which every request's check and every socket's handshake hold to the current one, an outdated token answering the app's coded 401 (`auth.accessChanged`) on which the client refreshes.

  - `JwtService` (as the apps had it, its options the kit's own types: `audience`, `issuer`, `expiresIn` in seconds, `secret`), `sessionProviders({ settings, errors, announce? })` (`JwtService`, `AccessVersions`, `Sessions` and `AccessTokenCheck`, over the app's `RefreshSessionStore` and `AccessVersionStore`, its `Clock`, `RealUUIDGeneratorService` and `DomainEventPublisher`).
  - `Sessions`: `start(account)`, `refreshClaims(token)`, `rotate(claims, account)`, `verifyAccess(token)`, `handshake(auth)`; a `SessionAccount` is `{ id, tokenVersion, accessVersion, claims }`, the app's claims beside `sub` and `av`.
  - `AccessTokenCheck`, the `RouteCheck` every route but a public one passes (the request's `user` set to the claims), `bearerToken(request)`.
  - `AccessVersions` (in memory, one API process): `isCurrent`, `changed(ids)` (after a write that moved versions: holds them and announces), `ended(ids, { except? })` (see the socket sessions' changeset), `hold(ids)`.
  - `RefreshSessionStore` and `AccessVersionStore`, the ports; `rotatedSession` and `rotationUpdates`, the rotation's rule for a store in memory and for one in a database (two conditional `updateMany`s); `MemoryRefreshSessions` in `/testing`.
  - In the main entry, `attemptLimit({ name, max, windowSeconds, keyFields, message })`, a binding's `rateLimit` that names what it limits (its counters `name:ip:fields`) and says so in its 429, and `attemptKey`.
  - `jsonwebtoken` becomes a dependency.

  To migrate an app's backend (the seed's commit is the worked example):

  - Schema, where the app lacks them (Grupo Terra has all three, and changes nothing here), an expand-only migration: `User.accessVersion Int @default(0)`; `RefreshSession.previousJti String?` and `rotatedAt DateTime?`; where the app had a `TokenRevocation` table, `UPDATE "User" SET "accessVersion" = 1 WHERE "id" IN (SELECT "userId" FROM "TokenRevocation" WHERE "expiresAt" > CURRENT_TIMESTAMP)`, so the access tokens it still refused stay refused (their users' newer tokens refresh once). Nobody is logged out. Stop reading and writing `TokenRevocation`, and drop it in a later migration.
  - `auth/utils/sessions.ts`: `sessionAccountOf(user)` (its claims: what `generateTokens` signed but `sub`, `ver` and `av`) and `authSessionProviders = sessionProviders({ settings: authConfig, errors: { sessionEnded: invalidRefreshTokenException, accessChanged: accessChangedException } })`; add `auth.accessChanged` (`Unauthorized`) to the contracts' `errorCodes`, the errors and the frontend's texts. Delete `jwtService.ts`, `jwtOptions`, `tokens.ts`'s signing, `refreshSessionExpiry`, `refreshReuseGraceMs`, `startSession`, `RefreshTokenClaims`, the `RefreshSession` entity and port, `AuthCheck`, `AccessTokens`, `AccessVersions`, `SocketAuthService`, the token revocation's files, and the fake refresh sessions (bind `MemoryRefreshSessions`).
  - The module: `...authSessionProviders` and `{ provide: RefreshSessionStore, useClass: RealRefreshSessionRepository }` (its `rotate` runs `rotationUpdates(rotation)`'s two `updateMany`s, the second only when the first wrote nothing); `AccessVersionStore` bound to an adapter over the accounts (`versionsOf(ids)`), in the module that owns them (the seed's user module, whose `uses` name auth's `AccessVersions`, and auth's `uses` its `AccessVersionStore`). `app.setup.ts` checks `container.get(AccessTokenCheck)`; the e2e harness overrides `AccessTokenCheck`.
  - Login: `perform(this.sessions).start(sessionAccountOf(user))`. Refresh: `perform(this.sessions).refreshClaims(token)`, the account found and allowed (active, its status), then `perform(this.sessions).rotate(claims, sessionAccountOf(user))`. Logout, deactivation and a new password write `tokenVersion` and `accessVersion` plus one; a change of what the tokens say, `accessVersion` alone; each command then runs `perform(accessVersions).ended([id])` after ending the sessions (`ended([id], { except: { sid } })` when its answer gives the writer new tokens, a user's own new password), `changed([id])` after a change of access alone (see the socket sessions' changeset).
  - Grupo Terra: no schema change and nobody logged out (its tokens' claims are the kit's). Its `AccessVersions` (`user/access/accessVersions.service.ts`) goes for the kit's, which `authSessionProviders` puts in the auth module, over a `UserAccessVersions` store the user module binds (`versionsOf`, reading what its `hold` reads today): the user module's and `purchaseSetup`'s `uses` name the kit's `AccessVersions` (auth's provider) instead of the user module's own, and auth's `uses` gain `AccessVersionStore`. Its `access.changed` becomes `sessionProviders`' `announce`, for both reasons, the spared session left out (`(userIds, { except }) => accessChanged(userIds, except?.sid)`): a tab still on the frontend from before hears of an `ended` only this way, and shows its re-login at once (corrected in 0.5.0: this note first said to announce only `accessChanged`). Trocar senha: `ended([id], { except: { sid } })` in place of `hold` (the socket sessions' changeset).
  - The socket's handshake: `await sessions.handshake<Claims>(socket.handshake.auth)`; the module `uses: [Sessions]`.
  - `loginRateLimit`: `attemptLimit({ name: "login", max, windowSeconds, keyFields: ["email"], message })`; a route that reused it gets its own name, key fields and message.

- 71857a1: `@elvis8899/kit-server/sessions` closes an open socket when its login's sessions end or its access changes: until now a socket whose user logged out, was deactivated or lost a role went on hearing the live updates until it disconnected by itself (README, "Sessions").

  - `AccessVersions.ended(ids, { except? })`, beside `changed(ids)`: after a write that ended the sessions (logout, deactivation, a new password, a deletion), where `changed` is now for a change of access alone (a role, a permission). Both hold the new versions, announce them (`announce`), then tell the listeners.
  - The writer's own session spared: a write that ends the login's sessions but answers the session that made it new tokens (its owner's new password) calls `ended([id], { except: { sid } })`, `sid` from the request's claims. That session's sockets stay open, and the announcement says it's spared, so its tab isn't told to refresh with the refresh token the same write ended before the answer with its new tokens reaches it (which would end in a re-login); the login's other sessions end, their sockets closed. Access tokens now carry their session's `sid` (`AccessClaims.sid`), as refresh tokens did, so the request's claims and a socket's handshake know it; a token from before spares nothing, and nothing else changes for it.
  - `AccessVersions.watch(listener)`: hears each `{ userIds, reason: "ended" | "accessChanged", except? }` after it is held and announced (so an app's `access.changed` reaches the tabs before their sockets close), until the function it returns is called. `hold(ids)` tells nobody. `sessionProviders`' `announce(userIds, change)` gets the same change, and may answer undefined to announce nothing (an `ended`, whose sockets close anyway, or the spared session's).
  - `SocketSessions`, one of `sessionProviders`' providers: `opened(socket, claims)` keeps a socket once its handshake passed and it joined its rooms, checking its token again (one whose access moved during the handshake closes at once, `false`); `closed(socket, userId)` forgets it on disconnection. On either reason it closes the login's sockets (`disconnect(true)`): the client refreshes, then connects again with its new access or, refused, goes to the login page. A socket is anything with `disconnect(close?)` and an optional `connected` (Socket.IO's server `Socket` as it is): the kit takes no socket library.
  - An access token expiring while its socket is open closes nothing: every change of its login's sessions or access does, and the client refreshes at its next request. Closing at expiry would refresh every idle tab each access token lifetime, keeping its session alive forever.

  To migrate an app (the seed's commit is the worked example):

  - Every write that ends sessions calls `ended([id])` instead of `changed([id])`: logout, deactivation, deletion, a new password set by someone else. A change of access alone keeps `changed`.
  - A write whose own answer carries new tokens (a user's own new password: Grupo Terra's Trocar senha, which calls `hold` so its tab isn't told to refresh with the tokens it ended) calls `ended([id], { except: { sid: request.user.sid } })` instead of `hold`: the account's other browsers' sockets close, and the tab that made the change keeps its socket. Its client, once it stores the new tokens, connects its socket again with them. Don't turn that `hold` into a plain `ended`: the changing tab would get its socket closed (and an app's `access.changed`) before the answer, refresh with the ended refresh token, be refused and log in again. An app whose change of password answers no tokens and ends every session, its own included (Quintal Mágico's), calls plain `ended`. The seed's change of password is the worked example.
  - The socket gateway takes `SocketSessions` (the live-updates module `uses: [Sessions, SocketSessions]`) and, on each connection: `client.on("disconnect", () => sockets.closed(client, user.sub))`, then joins its rooms, then `await sockets.opened(client, user)`.
  - The frontend's live-updates client: on `disconnect` with reason `"io server disconnect"`, which Socket.IO doesn't reconnect, refresh once and connect again; when the API refuses the refresh (an API error with a code), end the session (the login page) instead of connecting.
  - An app announcing access changes to its tabs (`announce`) keeps it: the announcement goes out before the sockets close, and its tabs, reconnecting after their refresh, don't need a reconnection of their own (one is harmless). It now gets the change as its second argument: announce an `ended` too, leaving out the spared session (`change.except`), so a tab on a frontend from before the sockets closed shows its re-login at once (corrected in 0.5.0: this note first offered announcing only `accessChanged`).

- fbb544c: `serveApi({ strictModules })`: the container holds each module to its `uses` while it builds, the rule `moduleBoundaries` (`/testing`) checks in a spec, now one rule in two places (`moduleRule`). A module's provider, or a route check its routes name, taking a token its module neither provides nor lists among its `uses`, nor is the shared module's, an `open` one or the container, stops the API from starting with the error `moduleBoundaries` would report (`"MachineCostsQuery (machine) takes PurchaseLookup, purchasing's: list it among machine's uses (its defineModule's)"`); the shared module's providers take only the shared module's. `strictModules: true` names the shared module `shared`; `{ shared, open }` as `moduleBoundaries` takes them. Off by default. What `override` provides (an e2e spec's stand-ins) isn't held to it, nor what a preparation gives (a use case's run). `new Container(providers, { boundaries })` takes the same check (`ContainerBoundaries`) for a container made by hand. `AppModule`'s doc no longer says the container ignores `uses`.

  To turn it on, an app whose `moduleBoundaries` spec passes (Grupo Terra's, Quintal's once it has one) adds `strictModules: true` to `serveApi` (or `{ shared, open }`, as its spec passes them to `moduleBoundaries`), and its e2e specs, which all start the app, then check it on every run.

- b2c2445: `@elvis8899/kit-server/testing`, a second entry point for what an app's specs check of the kit's promises, which every app copied into its `test/util`. It imports no test runner: each check answers the problems it finds, which the specs expect empty (README, "Testing").

  - `runChecks(...checks)`, the specs' `UseCaseObserver` (`ready()` before the tests, `failures()` after each), with `changeCheck({ eventKey, exempt })` (a command that succeeded announced its change, or said it changed nothing) and `routeErrorCheck(modules, { user })` (a refusal is one the run's own route documents). It finds a run's route by the literals its binding puts in the input, calling each binding with a request standing for any: an upload's form included, and what the request gave counts as a literal that holds whenever the input has a value there. `RunCheck` for an app's own; `routeUseCases(modules, options)` and `presentLiteral` for a spec of its bindings.
  - `unservedRoutes(modules, tables)`, `undocumentedRoutes(document, tables, prefix)` and `unprovidedUseCases(container, files)`, the contract routes spec; `domainErrorProblems(files, { locales })`, the domain errors spec; `moduleExports({ dir, pattern, load })` reads the files they take.
  - `moduleBoundaries(modules, { shared, open })`: each module's classes and route checks take only its own providers, the shared module's, the `open` tokens, the container and its `uses`; the shared module takes nothing of the others'; every use is another module's provider some class takes; no two modules share a name. `AppModule.uses` is documented as what this checks, no longer as an app's spec file.
  - `handlerContainer({ defaults, providers, observer })` and `typedGet` for the use cases' specs, and `boundRoute`, `checkedRequest` and `passes` for a `RouteCheck`'s.

  Breaking: the main entry no longer exports what only specs read. `/testing` re-exports the four a spec still calls: `subscribeAll`, `errorAnswer` (and `ErrorAnswer`), `domainErrorStatuses` and `servedPath`. `runNameOf`, `useCasesOf`, `documentedCodes`, `isUseCase`, `tokenOf` and `dependenciesOf` are exported by neither: only the copies the checks above replace called them. `domainErrorBody`, `UseCaseObserver`, `observedRuns`, `UseCaseRun` and `joinModules` stay. `resetDatabase` is `/testing`'s too (see the repositories' changeset).

  To migrate an app's backend:

  - Delete `test/util/routeErrors.ts`, `screenChanges.ts`, `useCaseChecks.ts`, `typedGet.ts` and `routeChecks.ts`. Add `test/util/runChecks.ts`, `export const appRunChecks = runChecks(changeCheck({ eventKey: RESOURCE_CHANGED, exempt: changesNoScreen }), routeErrorCheck(appModules, { user: (id) => ({ sub: id, email: id, role: id }) }))` (the user the app's checks set, a list field as a list: `permissions: []`), and a setup file `test/util/runChecks.setup.ts` with `beforeAll(() => appRunChecks.ready())` and `afterEach(() => { expect(appRunChecks.failures(), "use case runs the run checks refuse").toEqual([]); })`, which replaces the two old ones in `vitest.config.mts`'s `setupFiles`.
  - `test/util/handlerModule.ts`: build the container with `handlerContainer({ defaults, providers, observer: appRunChecks })` (and `subscribeAll` from `/testing`); `test/util/e2eApp.ts`: `container.override(UseCaseObserver, appRunChecks)` and `typedGet` from `/testing`.
  - `contractRoutes.e2e-spec.ts`: `expect(unservedRoutes(appModules, apiRouteTables)).toEqual([])`, `expect(undocumentedRoutes(swaggerJson, apiRouteTables, apiPrefix)).toEqual([])`, and `unprovidedUseCases(e2e.container, await moduleExports({ dir: "src/modules", pattern: /^\w+\/(commands|queries)\/\w+\.(command|query)\.ts$/, load: (path) => import(`@modules/${path}`) }))`.
  - `domainErrors.unit-spec.ts`: `expect(domainErrorProblems(await moduleExports({ … /^\w+\/domain\/\w+\.errors\.ts$/ … }), { locales })).toEqual([])`.
  - A new `moduleBoundaries.unit-spec.ts`: `expect(moduleBoundaries(appModules, { open })).toEqual([])`, `open` being the tokens every module may take (each port's Reads, a module's exported ports), and fix what it finds.
  - The route checks' specs import `boundRoute`, `checkedRequest` and `passes` from `/testing`; a spec reading `loadRoutes` calls `routeUseCases(appModules, { user })` and compares with `presentLiteral`; one importing a moved name (`servedPath`, `subscribeAll`, `errorAnswer`, `domainErrorStatuses`) imports it from `/testing`. Grupo Terra's and Quintal's files that read the others (`routeErrors.ts`, `moduleBoundaries.unit-spec.ts`'s own check, `contractRoutes.e2e-spec.ts`'s `isUseCase`, `bindingErrors.unit-spec.ts`' `useCasesOf`, `domainErrors.unit-spec.ts`' statuses) are the ones this migration rewrites or deletes.
  - A refusal that passed before may fail now: an upload's binding is read, and a run is held to the route whose request-given fields its input has.

- c53f4a8: Move every kit package to 0.4.0 together, in every `package.json` that lists one (the backend's, the frontend's and the contracts package's), in one commit, then check `bun pm ls --all` shows one kit-routes: a kit-server 0.4 beside contracts still on kit-routes 0.3 installs two copies of its named contracts' registry, and Swagger's `$ref`s point nowhere. An app on an older version applies every release's migration on the way, 0.3.1's plugin majors included (`@fastify/rate-limit` 11, `@fastify/swagger-ui` 6): the steps are in the repository's `packages/README.md`, "Upgrading an app".

  kit-angular's peer on kit-routes, and kit-angular-testing's on kit-angular and kit-routes, are `^0.4.0`, no longer `>=0.1.0 <1.0.0`: 0.4.0 imports types only kit-routes 0.4.0 has, which with `skipLibCheck` an older one would have turned into `any` without an error. Each later minor moves them with it (`^0.5.0`), so the installer warns until the kit packages match.

### Patch Changes

- Updated dependencies [0f7f99e]
- Updated dependencies [4830ee9]
- Updated dependencies [c53f4a8]
  - @elvis8899/kit-routes@0.4.0

## 0.3.1

### Patch Changes

- 39e8516: Its Fastify plugins are on their latest versions: `@fastify/rate-limit` 11 and `@fastify/swagger-ui` 6 (the documentation's static files behind the same hooks as its pages, GHSA-j7qm-jhpc-mj26), `@fastify/helmet` 13.2.1. Nothing changes for the app: `serveApi`'s options, the rate limits and the Swagger page are as before.
- @elvis8899/kit-routes@0.3.1

## 0.3.0

### Patch Changes

- @elvis8899/kit-routes@0.3.0

## 0.2.1

### Patch Changes

- b44117d: `domainError` and `changedMeanwhileError` declare what they return (`DomainErrorClass`, a class of `DomainError`s with its `kind` and `code`; `ChangedMeanwhileDomainError` for the latter), so the published types keep the `DomainError` and `Error` base: throwing or rejecting with these errors satisfies typescript-eslint's `only-throw-error` and `prefer-promise-reject-errors`, and `instanceof` narrows to an `Error`.
  - @elvis8899/kit-routes@0.2.1

## 0.2.0

### Minor Changes

- ac32007: `@elvis8899/kit-server`, new: the API server on Fastify that serves kit-routes' route tables. A container without decorators (`injectable`, `factory`, `preparation`), modules (`defineModule`), use cases (`Command(Input)`, `Query(Input)`) run between the app's hooks (`RunHooks`), the pipelines' helpers (`perform`, `orFail`, `bindAll`, `inputsRTE`…), domain events (`DomainEventPublisher`, `onDomainEvent`, `afterCommand`) and errors (`domainError`, `changedMeanwhileError`, `HttpError`), routes bound to their use cases (`bindRoutes`, `bind`, `bindBy`, checks, rate limits, files and uploads) and `serveApi`, which serves them with their OpenAPI document and Swagger UI.

### Patch Changes

- @elvis8899/kit-routes@0.2.0
