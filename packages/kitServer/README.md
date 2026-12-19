# @elvis8899/kit-server

An API server on [Fastify](https://fastify.dev) 5 that serves the route tables of [`@elvis8899/kit-routes`](../kitRoutes/README.md): each route bound to a use case (a command or a query written as an [fp-ts](https://gcanti.github.io/fp-ts/) pipeline), run between the app's hooks, over a small container. No decorators, no reflection: a class lists what it takes. Ships as ESM with its types.

```bash
bun add @elvis8899/kit-server @elvis8899/kit-routes zod fastify fp-ts pino pino-http @fastify/request-context
```

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## What it holds

- **Container**: `Container` (one instance per token, built on first use; `init()`/`close()` run `onInit`/`onClose` in dependency order), `injectable(Class, [deps])` (what a constructor takes, checked against its parameters), `factory(token, [deps], fn)`, `Provider`, `Token`. A use case it builds gets its run besides (its logger, events, hooks, clock and UUIDs), so its constructor takes only its own dependencies.
- **Modules**: `defineModule({ name, providers, uses, routes, subscriptions })`, `joinModules`. A module's classes take only its own providers, the shared module's, the container and its `uses` (what it takes of other modules'): `moduleBoundaries` (`/testing`) checks it in a spec, and `serveApi({ strictModules: true })` (or `{ shared, open }`, as `moduleBoundaries` takes them) holds the container to it while it builds, so a provider or route check taking a token its module neither provides nor uses stops the API from starting, naming the module and the token. Off by default; `override`'s stand-ins aren't held to it.
- **Use cases**: `Command(Input)<Answer>` and `Query(Input)<Answer>` (the input's Zod schema, parsed before the pipeline runs: a 422 named for the use case when it doesn't parse), `given<T>()` for a field taken as is, `pipeline(input)` answering an `RTE.ReaderTaskEither<UseCaseEnv, Error, Answer>`, `logged(input)` for what the logs keep, `recordingBy(userId)` (the clock read once, new ids); `UseCases.execute(run(X, input))` runs one from anywhere. `useCaseRuntime([tokens], (...deps, { events }) => hooks)` gives what their runs take besides the app's logger, publisher and clock: `UseCases`, a silent `UseCaseObserver`, the UUIDs and the `RunHooks`, the app's then `observedRuns`, always last, so the specs' run checks see every run; every container prepares the use cases it builds with it.
- **Run hooks**: `RunHooks` (the app's hooks, in order, `useCaseRuntime`'s: each starts before the pipeline and ends, awaited, before the run answers), `logReceived`, `announcedRuns(publisher)`, `observedRuns(observer)` (the observer told of each run, which `useCaseRuntime` adds itself) (a command's `afterCommand` subscribers).
- **Pipeline helpers**: the fp-ts modules (`FPF`, `RTE`, `TE`, `E`, `O`, …), `perform(port).method(…)` (a port's TaskEither methods as logged steps), `orFail`, `orConflict`, `allRTE`, `bindAll`, `inputRTE`, `inputsRTE`, `validateWith`, `executeTask`, `executeTasks`, `publishRTE`, `nothingChangedRTE`.
- **Events**: `DomainEventPublisher` (each event checked against the app's schema, subscribers awaited, their errors logged), `onDomainEvent(key, Provider, handle)`, `afterCommand(Command, Provider, handle)`, and the `DomainEvents` interface an app merges its events into.
- **Errors**: `domainError(kind, code, text)` and `changedMeanwhileError(code, text)` (one class per error, a `DomainErrorClass` of `DomainError`s; the code's HTTP status comes from its kind), `HttpError` with `unauthorized()`, `forbidden()`, `unprocessable()`, `tooManyRequests()`.
- **Edits**: `editGuard({ changed })` gives `editedForm`, `takeAsRead` and `ifAsRead`, which refuse a save over someone else's change ([Edits over someone else's change](#edits-over-someone-elses-change)).
- **HTTP**: `bindRoutes(tag, routes, bindings)` (every route of a table bound: its OpenAPI texts, `public`, `checks`, `rateLimit`, `headers`, and `run: bind(UseCase, (call, request) => input)` or `bindBy({...}, choose)`), `RouteCheck`, the `BindingOptions` interface an app merges its own binding fields into, `serveApi(options)` (which writes the OpenAPI document), `readUpload(request, maxBytes)`, `FileContent` for a route answering a file's bytes (served under its `name` to open in the browser, or without one as it is), `attemptLimit({ name, max, windowSeconds, keyFields, message })` for a binding's `rateLimit` (attempts per client IP and the body's key fields, each use naming what it limits and saying so in its 429; its counters' key, `attemptKey`, is `name:ip:fields…`, each field lowercased, and `name:ip` without key fields).
- **Repositories**: `portBindings(DatabaseToken)` gives `portBinding({ port, real, fake, reads?, exported? })` (a port's adapters, declared once beside it, its Reads and what its module exports checked to be classes the port extends), `repositoryOf` (the owner module's binding, the port to its database repository), `readsOf` (the Reads another module takes, over a repository of its own, one provider per binding whichever module lists it) and `exportedOf`; `FakeRows<Entity>` (a fake's rows by id, in insertion order: `given`, `held`, and `read`, `readById`, `first`, `pageOf` for its methods), `uniqueKeys<T>()({ key: { key, error } })` with `clashOf`, `ensureFree`, `repeatedKey`, `afterWrite` and `scoped` (a row's unique keys declared once, which the domain's checks, the fake and the Prisma adapter all read), `validateRows`, `validateMaybeRow`, `loadPage`, `Paginated`, `PageWindow`, `PageRequestSchema` (a page's query as the window of its rows, for a query's input) with `PaginatedQueryParams<Filters>` (what a paginated read takes), `RowValidator`, and `unknownException` (a 500 coded `unknown`, its cause kept for the logs, its text in Portuguese and English).
- **Infrastructure**: `createAppLog({ name, level, pretty? })` (the app's one pino: `requestLog` for `serveApi`, `logger` for the container, [Logs](#logs)), `Logger` (its lines carrying the request being answered), `Clock` with `SystemClock(timeZone)` and `clockProviders(timeZone)`, `RealUUIDGeneratorService`, `UUID`.
- **Days and dates**: days are `yyyy-MM-dd`, as `Clock`'s `today`. `dayStartIn(timeZone)(day)` is the instant a day starts there, daylight saving included (`const businessDayStart = dayStartIn(businessTimeZone)`, to filter a column of instants by days), `toDbDate` and `fromDbDate` go to and from a `@db.Date` column, `DbDateColumn` reads one in its row's schema, `monthDays("2026-02")` gives a month's first and last. `DateType` is a moment in an entity (an ISO string, a timestamp or a `Date`; null for now) and `BaseDateEntity` its `createdAt` and `updatedAt`.

The OpenAPI document's fixed texts (an error body's fields, a file's answer) are in Portuguese.

The index exports only these, by what an app does: the routes' registration, the OpenAPI document's pieces and the error answers' internals are the kit's own, and change without a breaking release. What only an app's specs need is in `@elvis8899/kit-server/testing` ([Testing](#testing)), a login's tokens in `@elvis8899/kit-server/sessions` ([Sessions](#sessions)), the helpers of an app on Prisma in `@elvis8899/kit-server/prisma` ([Prisma](#prisma)), the files users upload in `@elvis8899/kit-server/storage` ([File storage](#file-storage)), Prometheus' metrics in `@elvis8899/kit-server/metrics` ([Metrics](#metrics)), who changed what in `@elvis8899/kit-server/audit` ([Audit](#audit)), and PDF documents in `@elvis8899/kit-server/pdf` ([CSV and PDF](#csv-and-pdf)).

## Usage

An app's contracts declare the routes ([kit-routes' README](../kitRoutes/README.md)); its server binds each one to a use case.

```ts
// book/commands/addBook.command.ts
import { Command, FPF, injectable, RTE, type UseCaseEnv } from "@elvis8899/kit-server";
import { z } from "zod";
import { BookRepository } from "../database/bookRepository.js";

const Input = z.object({ title: z.string().min(1) });
type Input = z.output<typeof Input>;

export class AddBook extends Command(Input)<{ id: string; title: string; addedAt: Date }> {
  constructor(private readonly books: BookRepository) {
    super();
  }

  protected pipeline({ title }: Input) {
    const { newId, now } = this.recordingBy("system");
    return FPF.pipe(
      RTE.right({ id: newId(), title, addedAt: now }),
      RTE.tap((book) => RTE.fromTaskEither(this.books.save(book))),
    );
  }
}
injectable(AddBook, [BookRepository]);
```

```ts
// book/book.module.ts
import { bind, bindRoutes, defineModule } from "@elvis8899/kit-server";
import { bookRoutes } from "@my-app/contracts";
import { AddBook } from "./commands/addBook.command.js";

export const bookModule = defineModule({
  name: "book",
  providers: [AddBook, { provide: BookRepository, useClass: MemoryBookRepository } /* … */],
  // Every route of the table, each bound; a use case answering something
  // else than the route, or an input it doesn't take, doesn't compile
  routes: bindRoutes("Livros", bookRoutes, {
    addBook: { summary: "Cadastrar um livro", run: bind(AddBook, ({ body }) => body) },
    // …
  }),
});
```

```ts
// main.ts
import { clockProviders, createAppLog, defineModule, DomainEventPublisher, factory, Logger, logReceived, serveApi, unauthorized, useCaseRuntime } from "@elvis8899/kit-server";
import { z } from "zod";
import { bookModule } from "./book/book.module.js";

const appLog = createAppLog({ name: "library", level: "info" });
const AppEvent = z.object({ eventKey: z.string(), payload: z.unknown() });

const sharedModule = defineModule({
  name: "shared",
  providers: [
    { provide: Logger, useValue: appLog.logger },
    factory(DomainEventPublisher, [Logger], (logger) => new DomainEventPublisher(logger, AppEvent)),
    ...clockProviders("America/Sao_Paulo"),
    // UseCases, the UUIDs and the runs' hooks: here the request logged, with
    // the app's own tokens first (an audit log, metrics) when it has any
    ...useCaseRuntime([], () => [logReceived]),
  ],
});

const api = await serveApi({
  modules: [sharedModule, bookModule],
  prefix: "/v1/",
  // Every route but a public one passes these first
  checks: () => [
    {
      check: (request) => {
        if (!request.headers.authorization) throw unauthorized();
      },
    },
  ],
  requestLog: appLog.requestLog,
  info: { title: "Library", version: "1.0" },
});
await api.listen(3000, "0.0.0.0");
```

Swagger UI is at `/swagger/` (`swaggerPath`), its document at `/swagger/json`. `serveApi` also takes `override` (replace providers before any is built: an e2e spec's stand-ins), `strictModules` (each module held to its `uses`, above), `onChecked` (once a request passed its checks), `setup` (the app's own hooks and routes), `attach` (what shares the HTTP server, such as sockets), `extraPaths`, `trustProxy` (from the environment with `parseTrustProxy(process.env.TRUST_PROXY)`: false, true or a list of IPs and CIDRs) and `locales`.

### What an app declares by merging

```ts
declare module "@elvis8899/kit-server" {
  // The events it publishes, which onDomainEvent and publishRTE are typed by
  interface DomainEvents {
    bookAdded: { eventKey: "bookAdded"; payload: { id: string } };
  }
  // What its checks read of a binding
  interface BindingOptions {
    roles?: readonly Role[];
  }
}

declare module "fastify" {
  // Who asks, as its checks set it; bindings read it from the request
  interface FastifyRequest {
    user: { sub: string };
  }
}
```

Where the app names its languages in kit-routes' `ErrorLocales`, a domain error's text is one per language (`{ "pt-BR": "…", "en-US": "…" }`), its `message` the first one's, and its body carries `messages`; pass the same `locales` to `serveApi` for the OpenAPI document.

Domain errors register their codes when their classes load: a route listing a code no loaded class declares stops `serveApi` from starting.

`kit-server`, `kit-routes`, `zod` and `@fastify/request-context` hold module-level state (the contracts' registry, the error codes, the request's context): the app must load one copy of each, as a workspace or a deduplicated install does.

## Logs

`serveApi` logs each request (`request completed`, with its `req`, `res` and `responseTime`), and what's logged while one is handled carries its `req`. **Its credentials are never in it**, whichever pino-http the app gives as `requestLog`: `[Redacted]` stands for

- a header, query parameter or path parameter named as a credential, whatever its spelling: a name ending in authorization, cookie, token, secret, password, API key, JWT, signature or credential (`Authorization`, `X-Api-Key`, `?access_token=`, the `:token` of `invites/:token`), in the address as in the parsed query;
- any value that is a bearer or basic credential, or a JWT, whatever its name;
- where nothing names a path's parts, its long opaque segments (16 characters or more with a digit or a capital), so a record's UUID too: the page in `Referer`, which may be the one a link with a token opened, and a path no route matches;
- the cookies an answer sets (with `createAppLog`).

`serveApi({ secretNames: ["pin"] })` adds names of the app's own; nothing takes one away. A route's secret named otherwise (`:code`) needs its name there. `secretPages: ["/invites/:token"]` names the app's pages whose address holds a secret: every parameter of theirs is hidden in `Referer`, however short, where without it only the long ones are. Each is the page's whole path as the address shows it, with the prefix of an app served under one (`/app/invites/:token`). The routes, the checks and the use cases read the request as it came. What a use case logs of its input is its `logged`'s.

`createAppLog({ name, level, pretty })` writes JSON lines with the app's `name` and the time in ISO, or with `pretty` one readable line each through `pino-pretty`, which the app installs; a spec reads them from its own `stream`.

## Sessions

`@elvis8899/kit-server/sessions` holds a login's tokens from its first to its last, in one session model:

- **Refresh sessions.** A login starts one; its refresh tokens are single-use, each refresh replacing the session's jti (`ver`, the account's token version, `sid` and `jti` in the token). A token used again ends the whole session, since it may have been stolen. But the token a refresh just replaced refreshes once more for a minute (`refreshGraceMs`): the answer carrying its successor may have been lost, or the tab reloaded, and the browser sends it again. The grace counts from the first rotation, and only from the session it belongs to.
- **Access versions.** Access tokens carry the account's access version (`av`; a token without one counts as 0) and their session (`sid`, as its refresh token does). Every request's check and every socket's handshake hold it to the account's current one, which `AccessVersions` keeps in memory, reading the store only for an account it doesn't hold or a token that doesn't match. Of two reads at once, the one that started later counts, whichever answers last, so a request's slow read never puts back the version a write replaced. An outdated token is the app's `accessChanged` error, a coded 401 on which the client refreshes and tries again: a change of the account's access (its role, its permissions) reaches its tabs without logging anyone out. Ending the sessions (everywhere at once, a deactivation, a new password) moves both versions, so the refresh fails too. **One API process**: each write that moves a version tells `AccessVersions` once done, `ended(ids)` when it ended the sessions and `changed(ids)` when only the access changed, and another process's copy would go on holding the old version.
- **One session, or all of them.** `Sessions.end({ sub, sid })`, with the claims of the request's access token, logs out of one device: the session it names ends, its login's others going on. `endSessions` of the app's own (moving both versions), then `AccessVersions.ended([userId])`, logs out everywhere. What each leaves of an access token: after `ended`, nothing, its version being past, after a restart too. After `end`, nothing either while the API runs, which keeps the session in mind until its last access token expires (`accessTokenTtl` and a minute); but a restart forgets it, so a token copied before the logout passes again for what's left of its `accessTokenTtl`. Its refresh tokens never do. Both refuse it as `accessChanged`: a tab still holding it refreshes, is refused, and logs in again.
- **The writer's own session.** A write that ends the login's sessions but answers the session that made it new tokens (its owner's new password) spares that session: `ended([id], { except: { sid } })`, `sid` from the request's claims (`AccessClaims.sid`). Its open sockets stay open and the announcement says it's spared, so its tab isn't told to refresh with the refresh token the same write ended before the answer with its new tokens arrives; the login's other sessions end, their sockets closed. The client, given its new tokens, connects its socket again with them. A token from before access tokens carried `sid` spares nothing.
- **Open sockets.** A socket's handshake (`Sessions.handshake(socket.handshake.auth, socket.handshake)`) checks its access token as a request's check does, and `SocketSessions` keeps it from then (`opened(socket, claims)`, once it joined the app's rooms; it joins the socket to its login's room, `user:<id>`, and its session's, `session:<sid>`) to its disconnection (`closed(socket, userId)`). When its login's versions move, `AccessVersions` tells its listeners (`watch`, after holding the new versions and the app's `announce`), and `SocketSessions` closes that login's sockets: an ended session's, whose client, refused a refresh, goes to the login page, and a changed access's, whose client refreshes and connects again, checked at the handshake and joining the rooms of its new access. A socket is anything with `disconnect(close?)` and, for the rooms, `join(rooms)` (Socket.IO's `Socket` as it is), so the kit takes no socket library.
- **Announcing a change.** `sessionProviders`' `announce(userIds, change)` answers the app's event (its `access.changed`), published once the new versions are held and before the sockets close. Announce both reasons, `ended` as well as `accessChanged`: a tab still running a frontend from before the sockets closed (an open tab keeps the frontend it loaded) learns of an `ended` only from the event, refreshes, is refused, and shows its re-login at once; a current frontend, whose socket closes anyway, refreshes once (harmless). Leave out the session an `ended` spared: carry `change.except?.sid` in the event, and send it with `toUsers(server, userIds, { except })`, to the logins' rooms but that session's, so the tab whose answer carries its new tokens isn't told to refresh with the token the same write ended.
- **A claim of the app's own.** `sessionProviders({ claimCheck })` names a `ClaimCheck`, a class the container builds with the app's providers, whose `accepts(claims, request)` holds a token's claims to what sent it: a tenant's token (its `sch`) on its own tenant's host only. Every request's check (`AccessTokenCheck`) and every socket's handshake ask it, with the request's headers or the handshake's, after the token verifies and before its access version is read; false refuses it as an invalid token, a 401 without a code. An access token expiring while its socket is open closes nothing: every change of the login's sessions or access does, and the client refreshes at its next request.

What the kit owns: `JwtService` (HS256 over jsonwebtoken, a call's options over the defaults), the token pair and its claims, the rotation with its grace, the sessions' stores (`PrismaRefreshSessions`, in `/prisma`, over the app's table, and `MemoryRefreshSessions`), the access check (`Sessions.verifyAccess`), which `AccessTokenCheck` (a `RouteCheck`) and `Sessions.handshake` both ask. What the app keeps: its accounts (finding them, who may log in or refresh, the password), its claims, what moves their versions, the versions' store, its routes, contracts and use cases.

```ts
// auth/utils/sessions.ts: the app's account as the sessions see it, and their providers
export const sessionAccountOf = (user: User): SessionAccount<{ email: string; role: Role }> => ({
  id: user.id,
  tokenVersion: user.tokenVersion,
  accessVersion: user.accessVersion,
  claims: { email: user.email, role: user.role },
});
export const authSessionProviders = sessionProviders({
  settings: authConfig, // secret, refreshSecret, audience, issuer, accessTokenTtl, refreshTokenTtl (seconds), refreshGraceMs?
  errors: { sessionEnded: invalidRefreshTokenException, accessChanged: accessChangedException },
  // announce: (userIds, { except }) => accessChanged(userIds, except?.sid), // an event telling the accounts' open tabs at once, but the spared session's
  // claimCheck: SchoolClaims, // the app's own check of a token's claims
});

// auth/checks/schoolClaims.ts: a school's token opens only its school's host, requests and sockets alike
export class SchoolClaims extends ClaimCheck<AuthClaims> {
  constructor(private readonly schools: SchoolResolver) {
    super();
  }
  async accepts(claims: AuthClaims & AccessClaims, { headers }: ClaimRequest) {
    const [host] = [headers.host].flat(); // a header may be a list
    const school = await this.schools.schoolFor(host);
    return O.isSome(school) && claims.sch === school.value.id;
  }
}
injectable(SchoolClaims, [SchoolResolver]); // and SchoolResolver in the auth module's uses

// auth.module.ts: JwtService, Sessions, AccessVersions and AccessTokenCheck, over the app's stores
providers: [...authSessionProviders, { provide: RefreshSessionStore, useClass: RealRefreshSessions }, …], uses: [UserRepository, PasswordHasher, AccessVersionStore],
// user.module.ts: the accounts' module binds the store over its users, and uses auth's AccessVersions in the commands that move versions
providers: [{ provide: AccessVersionStore, useClass: UserAccessVersions }, …], uses: [AccessVersions],
// app.setup.ts
checks: (container) => [container.get(AccessTokenCheck), rolesCheck],

// login: once the password and the account's rules check out
perform(this.sessions).start(sessionAccountOf(user)) // { accessToken, refreshToken }
// refresh: the token checked, its account found and allowed by the app, the session rotated
FPF.pipe(
  this.sessions.refresh(refreshToken, {
    find: this.users.findById, // none: refused
    mayRefresh: (user) => user.active,
    account: sessionAccountOf,
  }),
  RTE.tap(({ sid, replayed }) => RTE.fromIO(() => noteForAudit({ id: sid, ...(replayed && { replay: true }) }))), // an app that audits it
  RTE.map(({ user, tokens }) => ({ ...tokens, user: viewOf(user) })),
);
// logout of this device: the session the request's token names
perform(this.sessions).end({ sub: user.sub, sid: user.sid });
// logout everywhere (and a deactivation, a new password set by someone else, a deletion): the app's write, then the process told; a change of access alone, changed([userId])
FPF.pipe(perform(this.users).endSessions(userId), RTE.chain(() => perform(this.accessVersions).ended([userId])));
// a new password changed by its owner: the other sessions end, this one gets new tokens in the answer
FPF.pipe(
  perform(this.users).changePassword(userId, hash), // moves tokenVersion and accessVersion
  RTE.chain(() => perform(this.accessVersions).ended([userId], { except: { sid } })),
  RTE.chain(() => perform(this.sessions).start(sessionAccountOf(changed))),
);
// the socket's handshake, then the socket kept until it disconnects: closed when its login's sessions end or access changes
const user = await sessions.handshake<Claims>(socket.handshake.auth, socket.handshake); // a 401 unless current (and its claims accepted)
socket.on("disconnect", () => socketSessions.closed(socket, user.sub));
await socket.join(roomsOf(user));
await socketSessions.opened(socket, user); // joins user:<sub> and session:<sid>; false: closed, its access moved during the handshake
// the app's access.changed event: every tab of its logins, but the spared session's
toUsers(server, userIds, { except: { sid: spared } })?.emit("access.changed"); // undefined for no logins

// the gateway takes the sessions as what it asks of them, so its spec stands in without a cast
class SocketGateway {
  constructor(
    private readonly sessions: SessionHandshake<Claims>,
    private readonly sockets: Pick<SocketSessions, "opened" | "closed">,
  ) {}
}
injectable(SocketGateway, [Sessions, SocketSessions]);
new SocketGateway({ handshake: vi.fn(() => Promise.resolve(claims)) }, { opened: vi.fn(), closed: vi.fn() }); // its spec
```

- `RefreshSessionStore`: `create(session)`, `rotate(rotation)` (atomically: `"rotated"` from the current jti, `"replayed"` from the previous one replaced since `reusableSince`, `"refused"` otherwise; what each means is `Sessions`'), `deleteById(id)`, `deleteExpired(userId, now)`. An app on Prisma extends `PrismaRefreshSessions` ([Prisma](#prisma)). `MemoryRefreshSessions` is the store in memory, exported here (and still from `/testing`), so an app's port binding names it as its fake from `src/` (`portBinding({ port: RefreshSessionStore, real: RealRefreshSessionRepository, fake: MemoryRefreshSessions })`); `find(id)` reads one, `held()` every one.
- `AccessVersionStore`: `versionsOf(userIds)`, the current versions, an account that doesn't exist left out; the app's adapter reads a column of its accounts, which its own writes move. It reads across tenants: a socket's handshake has no request context, so an app whose client scopes reads by tenant reads these outside the scope (a raw read, its ids unique across tenants).
- `AccessVersions`: `isCurrent(id, version)`, `ended(ids, { except? })` and `changed(ids)` (the new versions held, announced, then told to the listeners, `{ userIds, reason: "ended" | "accessChanged", except?, only? }`, `only` the session `Sessions.end` ended, its login's others going on, which is told but not announced), `hold(ids)` (held only: nothing announced, no socket closed), `watch(listener)` (an unsubscribe function back). `sessionProviders`' `announce(userIds, change)` gets the same change and answers the app's event, or undefined to announce nothing.
- `SocketSessions`: `opened(socket, claims)` (the socket joined to `sessionRoomsOf(claims)`, its login's `userRoom(sub)` and its session's `sessionRoom(sid)`, and the `sid` kept, for an `ended` that spares it), `closed(socket, userId)`; built by `sessionProviders`, on its `AccessVersions`. `toUsers(server, userIds, { except? })` is where an announcement goes: the logins' rooms (`server.to`), but the spared session's (`.except`), undefined for no logins (a server's `to([])` sends to everyone). An app that would rather re-check a socket in place than close it listens with `AccessVersions.watch` itself.
- `Sessions`: `start(account)`, `refresh(token, { find, mayRefresh, account })` (a pipeline's step, `{ user, tokens, sid, replayed }`; refused when the token doesn't verify, its account is gone or may not refresh, its `ver` is past, or it was used before, which ends the session), `end({ sub, sid })`, `verifyAccess(token, request?)` (`current`, `outdated` or `invalid`; the claim check given the request's headers), `handshake(auth, request?)` (the handshake's headers for the claim check), `errors`. `SessionHandshake<Claims>` is what a socket gateway asks of it, typed by the app's claims: a spec stands in for it with `{ handshake: vi.fn(…) }`, without a cast.
- `ClaimCheck<Claims>`: `accepts(claims, { headers })`, true to let the token through; `sessionProviders({ claimCheck })` binds it. Times come from the app's `Clock`, ids from `RealUUIDGeneratorService`.

## Repositories

A port is an abstract class; its adapters are a repository on the database and a fake in memory, declared once beside it and bound by the module, while the specs' harnesses find every declaration themselves. The binding is generic over the app's database token, given once, so a repository's constructor takes exactly that token's instance, a client extended per request or per tenant included (the token's class may return the extended client from its constructor: the kit reads nothing of it).

```ts
// shared/utils/database/portBinding.ts
export const { portBinding, repositoryOf, readsOf, exportedOf } = portBindings(PrismaService);

// user/database/user.ports.ts
export const userPorts = portBinding({ port: UserRepository, real: RealUserRepository, fake: FakeUserRepository });

// user/user.module.ts
defineModule({ name: "user", providers: [...commands, repositoryOf(userPorts)], routes: userBindings });

// user/domain/user.entity.ts: the keys the fake checks and the Prisma adapter maps
export const userKeys = uniqueKeys<User>()({
  email: { key: ({ email }) => email.toLowerCase(), error: userEmailTakenException },
});

// user/database/fakeUser.repository.ts
export class FakeUserRepository extends FakeRows<User> implements UserRepository {
  protected readonly validate = validateFromUnknown(User, "User");
  findById = this.readById;
  save = (user: User) => {
    const taken = repeatedKey(userKeys)(afterWrite(this.list(), [user]));
    return O.isSome(taken) ? TE.left(taken.value) : this.saveRow(user);
  };
}
```

## Edits over someone else's change

An edit form sends every field as it was when opened, so saving one over a change made meanwhile undoes that change unseen. `editGuard` refuses it. The record's answer carries a fingerprint of just what its form edits (16 characters, made only by the API), the save sends it back in the query string, and it's refused when those fields are no longer what they were. A change of anything else on the record (a stock, a status) refuses nobody, and a save that would leave the fields as they are passes, so one sent twice does.

The app makes its guard once, with its own error:

```ts
// shared/utils/editGuard.ts
export class EditedMeanwhileException extends changedMeanwhileError("edit.changedMeanwhile", "Outra pessoa alterou estes dados enquanto você os editava.") {}

export const { editedForm, takeAsRead, ifAsRead } = editGuard({ changed: () => new EditedMeanwhileException() });

// contracts: what Swagger says of it is the app's too
export const EditFingerprint = editFingerprint("Uma marca do que o formulário edita"); // in the record's answer
export const EditQuery = editQuery("O editFingerprint do registro como o formulário o abriu"); // the route's query
```

Then each edit form has a declaration, its guard in the use case and a conditional write:

```ts
// domain: every field of the request, with how the stored record holds it
export const bookForm = editedForm(BookRequest)<Book>({
  title: true, // the record's field of that name
  authorIds: ({ authors }) => authors.map(({ id }) => id),
  chapters: ({ chapters }) => inOrder(chapters), // a list in any order is the same one, unless the form orders it
  confirmSimilar: null, // the record doesn't hold it
});

// the view
editFingerprint: bookForm.fingerprint(book),

// the command: Input = z.object({ id: UUID, book: BookRequest, ...EditQuery.shape })
RTE.bind("after", ({ before }) => RTE.fromEither(FPF.pipe(changeBook(book, now)(before), bookForm.guard(editFingerprint, before)))),
RTE.tap(({ before, after }) => perform(this.books).save(after, before.updatedAt)),

// the Prisma repository: the row only as read, or of two saves at the same moment both would pass
save = (book: Book, read?: Date) =>
  transactionTask(this.prisma, async (tx) => {
    await takeAsRead(read, (updatedAt) => tx.book.updateMany({ where: { id: book.id, updatedAt }, data: { updatedAt: book.updatedAt } }));
    await tx.book.upsert({ … });
  });

// its fake
save = (book: Book, read?: Date) => ifAsRead(this.rows.get(book.id)?.updatedAt, read, () => this.saveRow(book));
```

- **A field the form doesn't cover** doesn't compile, and where the types can't see it, the form's file doesn't load.
- **The row read** is told by its revision: an `updatedAt`, or a `version` every write counts up. Each write must move it, so an `updatedAt` comes from the clock, and its column keeps milliseconds as a `Date` does (Prisma's `timestamp(3)`). `takeAsRead` without a `read` writes whatever is there: a new row, a write that isn't a form's. A repository whose writes are already conditional, with an error of its module's own (`ensureWritten(…, billChanged)`), needs only the form's guard.
- **An outcome that holds more than the record** says where it is: `bookForm.guard(editFingerprint, before, ({ after }) => after)`.
- **A save without a fingerprint** passes only while there's no record yet (`before` is null, or has none of the form's fields), which a route that also adds the record needs: its query is `EditQuery.partial()`. While tabs from before the app had fingerprints may still be open, `editGuard({ changed, acceptMissing: true })`, with every `EditQuery` partial, takes theirs: for the deploy that brings the guard, and gone in the next.
- **Two forms on a record** are two declarations, each with a fingerprint of its own name in the answer; both travel as `editFingerprint`.
- **What's hashed stays the same** across the kit's versions, since open tabs hold fingerprints through a deploy: a change of it is a breaking one.

The form stays open when refused, with what was typed and the API's message. Its spec is `expectStaysWhenRefused`'s (`@elvis8899/kit-angular-testing`), the use case's `editGuardCases`' and the repository's `savedAsReadProblems`' ([Testing](#testing)).

## Prisma

`@elvis8899/kit-server/prisma` holds the database helpers of an app on Prisma 7 through its pg adapter. They are structural: each reads the shape of what it's given (a model's delegate, `$transaction`, `$executeRawUnsafe`) and of Prisma's errors (their `code` and the pg adapter's `meta.driverAdapterError`), and imports nothing of Prisma, so the kit takes no Prisma dependency, not even a peer one, and a client extended with `$extends` works as the generated one does.

- `prismaTasks(() => this.prisma.user)`: a delegate's methods as TaskEithers, a rejection a 500 (`unknownException`, Prisma's error its cause).
- `rowReads(() => this.prisma.user, validate, { include?, orderBy? })`: `findById`, `findByIds`, `findAll`, `findWhere`, `findFirstWhere` and `findPage`, every row validated, the filters typed by the delegate's own.
- `PrismaRefreshSessions`: the sessions' `RefreshSessionStore` over the app's table, a model with `id`, `userId`, `currentJti`, `previousJti` and `rotatedAt` (nullable) and `expiresAt`: `class RealRefreshSessionRepository extends PrismaRefreshSessions { constructor(prisma: PrismaService) { super(() => prisma.refreshSession); } }`.
- `transactionTask(this.prisma, async (tx) => …)`: writes in one transaction, `tx` typed as the client's own (`TransactionOf<Db>`); a domain error the writes throw rolls it back and is the task's error, anything else a 500. `ensureWritten({ count }, changed)` stops one whose conditional write matched nothing.
- `mapUniqueViolations({ Index_name: () => error })` (a broken unique index, read from the error's cause, as its domain error), `indexesOf(keys, { key: "Index_name" })` (each of `uniqueKeys`' keys to its index, a key without one not compiling), `mapForeignKeyViolation(() => error)` (a write pointing to a row that's gone), `violatedUniqueIndex(error)`; `rethrowConflicts(map)` for writes inside a transaction, whose errors aren't wrapped yet: what `map` turns into a domain error is thrown as it, rolling the transaction back, anything else as it was.
- `rowsOf(schema, "Name")(() => this.prisma.$queryRaw`…`)`: the rows of a query that isn't a model's, each checked by its schema.
- `PrismaAuditLog`: the [audit](#audit) over a model with `id`, `userId String?`, `useCase`, `recordId String?`, `input Json?` and `recordedAt DateTime @default(now())`.
- `WritesSide`, `Written` and `Refusable`: the types of what another module's transaction writes into a module's tables, in the transaction (`"prisma"`) and in its fake.

```ts
const conflicts = mapUniqueViolations(indexesOf(userKeys, { email: "User_email_key" }));
save = (user: User) => FPF.pipe(this.users.upsert({ … }), TE.mapError(conflicts), TE.asUnit);
```

## File storage

`@elvis8899/kit-server/storage` keeps the files users upload. `FileStorage` is the port the use cases take: `put(key, body, mimeType)`, `get(key)` (the file, `{ body, mimeType }`, which a `content` route answers as it is, or none) and `remove(key)`, where removing a missing key succeeds. The caller picks the keys, and checks who may read a file before getting it. Its adapters are `S3FileStorage`, in an entry of its own, and `MemoryFileStorage` for the specs (`files`, by key).

```ts
import { FileStorage } from "@elvis8899/kit-server/storage";
import { s3BucketOf, S3FileStorage, s3Settings } from "@elvis8899/kit-server/storage/s3";

factory(FileStorage, [], () => new S3FileStorage(s3BucketOf(s3Settings(process.env))));
```

- **The bucket** is any S3-compatible one: `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` (us-east-1), and for a self-hosted server `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE=true`. `s3Settings` throws naming what's missing. The start creates a missing bucket, and fails when the storage can't be reached.
- **`keyOf`**, for an app with tenants: `new S3FileStorage(bucket, { keyOf: (key) => `${tenantId()}/${key}` })` keeps each one's files under its id. One that throws fails the call before anything is sent; `new MemoryFileStorage(keyOf)` fails there too, holding the files by the keys the use cases gave.
- **`onRequest(operation, outcome)`** is told of each request: `put`, `get` or `remove`, and `ok`, `missing` (no such file) or `error` (`storageRequests(metrics)` counts them, [Metrics](#metrics)).
- **A row and its file**: store the file before the row points to it, `RTE.orElseW(removeUnsavedRTE(storage, key))` after the write that may fail, and `removeUnusedRTE(storage, key)` for one nothing points to any more, whose failure is only logged.
- **What a file is**: `fileTypeOf(body)` tells JPEG, PNG, WebP, GIF and PDF by their first bytes, never by the name or the type the browser sent; `cleanFileName(name, type)` takes a name's path and control characters off; `fileExtensions` has each type's. An app's own enum of them, in its contracts, has these media types as its values.
- **The specs' buckets**: `emptyBucket(bucket)` and `deleteBucket(bucket)`, on the `S3Bucket` `s3BucketOf` gives.

## CSV and PDF

`csvFile(rows)` writes rows as the CSV Excel in Portuguese opens as it is: semicolons, decimals after a comma, marked as UTF-8. A cell is text, a number, `{ value, decimals: 2 }` for an amount, or null; `csvDay(day)` writes a day as 13/11/2026. Text that would run as a formula once opened (`=`, `+`, `-` or `@` first, full-width ones too, a tab or a line break) starts with a `'`; phones, one or several in a cell, and a signed number stay as they were typed.

`@elvis8899/kit-server/pdf` has `PdfRenderer`, a provider whose `render(document)` gives a PDF's bytes (a `TaskEither`) from pdfmake's definition (`PdfDocument`), in the Roboto pdfmake ships. `pdfmake` is an optional peer: the app that imports the entry installs it, and `@types/pdfmake` with it, without which `PdfDocument` is `any` and nothing checks a document. Whatever a document was made from, it reads only its fonts from the disk and nothing from the network, so a logo comes in as a data URL. The documents' layouts are the app's.

## Metrics

`@elvis8899/kit-server/metrics` counts and times what the API does, for Prometheus:

```ts
import { Metrics, observeRequests, serveMetrics, storageRequests, timedRuns } from "@elvis8899/kit-server/metrics";

factory(Metrics, [], () => new Metrics({ watched: { LoginCommand: ["unauthorized", "error"] } })); // the shared module's
useCaseRuntime([Metrics, …], (metrics, …) => [logReceived, …, timedRuns(metrics)]); // last, so its time has the other hooks'
setup: (fastify, container) => observeRequests(fastify, container.get(Metrics)); // serveApi's
new S3FileStorage(bucket, { onRequest: storageRequests(metrics) });
const metricsServer = await serveMetrics(api.container.get(Metrics), { port: 9464, host }); // in main.ts, closed as the app stops
```

| Metric                          | What                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| `http_request_duration_seconds` | each request, by `method`, `route` (its pattern, never the URL; `unmatched`) and `status` |
| `http_server_errors_total`      | the requests answered 5xx                                                                 |
| `use_case_duration_seconds`     | each run, by `use_case` and `outcome`: `ok`, its domain error's kind, or `error`          |
| `use_case_conflicts_total`      | the commands refused with a conflict                                                      |
| `file_storage_requests_total`   | with `storageRequests`, by `operation` and `outcome`                                      |

Prometheus doesn't count the increase a series is born with, so an alert on one by route or use case misses its first error: the totals are there at 0 from the start, and so are the use cases' outcomes named in `watched`. What an app counts of its own is `metrics.counter({ name, help, labels, from0 })`, which answers the function that counts one more: `const countPush = metrics.counter({ name: "push_notifications_total", help: "…", labels: ["outcome"] })`, then `countPush({ outcome: "sent" })`.

`serveMetrics` answers `GET /metrics`, the process' own metrics included, on a port of its own and without a token: the proxy must not forward it.

## Audit

`@elvis8899/kit-server/audit` keeps who changed what: an entry per command that succeeded, with its name (`useCase`), who asked (`userId`), the record it named (its input's `id`, or the id of what it answered), what it logs of its input (`logged`, never a password; cut past 16,000 characters) and when.

```ts
// The app's adapter, over its table (README, "Prisma")
export class RealAuditLog extends PrismaAuditLog {
  constructor(prisma: PrismaService) {
    super(() => prisma.auditEntry);
  }
}
injectable(RealAuditLog, [PrismaService]);
// { provide: AuditLog, useClass: RealAuditLog }, and in the specs { provide: AuditLog, useClass: MemoryAuditLog }

useCaseRuntime([AuditLog, …], (auditLog, …) => [logReceived, auditedRuns(auditLog, { unaudited: ["ReadNews"] }), …]);
serveApi({ …, onChecked: ({ user }) => keepRequester(user) });
```

- **Who asked** is the user a route's checks set, which `keepRequester` keeps for the request. A login and a refresh come without one: `identifyRequester(user.id)` in their pipeline, once it's known, names it.
- **What the input doesn't say**, learned as the command ran, goes in with `noteForAudit({ id: sid, replay: true })`, beside the input; an `id` in it is the entry's record.
- **An entry that fails to be written** is logged, and the command still answers.
- **Reading it**: `findPage(filter, window)`, newest first, by `userId`, `operation` (the whole name), `useCase` (part of it), `recordId`, `from` and `before`; a blank one is no filter.
- **More than the record**: an app whose entries name something else of the input, each in a column of its own and a filter, gives its schema, every field with what it is when the input doesn't name it:

```ts
export const AuditedSection = z.object({ section: z.enum(Section).nullable().catch(null) });
export type AuditedSection = z.output<typeof AuditedSection>;
export abstract class AppAuditLog extends AuditLog<AuditedSection> {} // the token
export class RealAuditLog extends PrismaAuditLog<AuditedSection> {
  constructor(prisma: PrismaService) {
    super(() => prisma.auditEntry, AuditedSection);
  }
}
export class FakeAuditLog extends MemoryAuditLog<AuditedSection> {
  constructor() {
    super(AuditedSection);
  }
}
```

`MemoryAuditLog` has the `entries` recorded and the time the next ones get (`now`).

## Testing

`@elvis8899/kit-server/testing` holds the checks of what the kit promises, which every app's specs run, and the pieces of their harnesses. It imports no test runner: each check answers the problems it finds (none when the app holds), and the app's specs expect them empty, so it works with any runner; its setup file registers the run checks' hooks.

- **Metrics**: `useCaseRuns(metrics, "RenameBook")` (`{ ok: 2, notFound: 1 }`) and `requestsTo(metrics, "GET", "/v1/books/:id")` (`{ "200": 1 }`) read what was counted.
- **Every use case's run**: `runChecks(...checks)` is the specs' `UseCaseObserver`, which the harnesses give each container (`container.override(UseCaseObserver, checks)`, or `handlerContainer`'s `observer`); its `ready()` reads what the checks need, once per worker, and `failures()` takes the failures of the test that just ran. The checks: `changeCheck({ eventKey, exempt })` (a command that succeeded published `eventKey`, or said it changed nothing with `nothingChangedRTE`; `exempt` names the commands that change no screen) and `routeErrorCheck(modules, { user })` (a refusal is one the run's own route documents in its contract's `errors`: its route is the one whose binding's literals the run's input holds, found by calling each binding with a request standing for any, uploads included; `user` builds the user the app's checks set, from a text standing for any value). `RunCheck` is the shape of an app's own.
- **The app as a whole**: `unservedRoutes(modules, tables)` (the modules serve the contracts' tables exactly), `undocumentedRoutes(document, tables, prefix)` (the OpenAPI document has each route), `unprovidedUseCases(container, files)` (the container builds every command and query the files export), `domainErrorProblems(files, { locales })` (each domain error class is the kind and code it declares, its message readable and, where the app names its languages, written in each, every factory builds one from anything, no two share a code) and `moduleBoundaries(modules, { shared, open })` (each class takes only its module's providers, the shared module's, the `open` tokens, the container and its module's `uses`; the shared module takes nothing of the others'; every use is another module's provider that some class takes; no two modules share a name). `moduleExports({ dir, pattern, load })` reads the files these take, each loaded by the app's own `import()` so its aliases resolve (``load: (path) => import(/* @vite-ignore */ `@modules/${path}`)``, as `findPortBindings`' below).
- **Edits**: `editGuardCases({ form, stored, send, mine, theirs, elsewhere? })` tries an edit form's guard through its use case, a test for each case (a save over someone else's change refused, one sent again let through, one after a change `elsewhere` on the record too), and `savedAsReadProblems({ stored, save })` a repository's save of the row only as read, for a port's suite, [below](#edit-forms).
- **The sources and the database**: `uniqueIndexProblems({ migrations, sources, unbreakable })` (every unique index the migrations leave, partial ones included, has its domain error) and `moduleSeamProblems({ modules, schema, owners, allowed })` (no module imports another's repository port, names another's table or closes an import cycle), [below](#the-sources-and-the-database).
- **E2e calls**: `e2eClient(tables, http, { prefix })`, the typed client of the app's route tables over an HTTP agent (`http`, any agent of the shape `E2eAgent`: supertest's `request(app.server)` is one, which the kit doesn't depend on). `api.get | post | put | delete(path, request?, { headers }?)` call a route by method and path as kit-angular's `ApiService` does (the path, parameters, query string, body or upload typed by the route; a query parameter left out, null or blank isn't sent, a `Date` goes as its ISO text; an upload's file is `{ name, bytes }`), expect its status (201, 204 or 200) and answer the body read with its contract (`RouteSent`), failing with what the API answered otherwise. A field the contract doesn't have fails the call too, named with its route (`GET users/:id answers fields its contract doesn't have: password`; `lines[].cost` inside a list, `prices.*.cost` in a record): the API sends a use case's answer as it is, and a contract only drops what it doesn't know. A union's answer is held to the option that fits it best, a codec's or a transform's to what it reads, and nothing is extra where the contract takes anything (`z.unknown()`, a loose object). `onExtraFields` lists them instead ([below](#finding-every-extra-field)); `api.download` and `api.downloadPost` answer a `content` route's bytes with their type and disposition (`FileAnswer`); `refusal.get | post | put | delete` make the same calls expecting a refusal (from 400) and answer its `Refusal` (`{ status, code?, details? }`, the code typed by the route's `errors`: a check's 403 or an input-shape 422 has only its status). A body its contract refuses goes through the agent itself, since these are typed.
- **Harnesses**: `handlerContainer({ defaults, providers, observer })` (a spec's container: the app's defaults, the spec's providers replacing them, the run checks), `typedGet`, `findPortBindings({ dir, pattern, load })` (every `portBinding` the matching files export, each once), `fakeProviders(bindings)` (each port, its Reads and what it exports bound to its fake, the fake under its own class too) and `realProviders(bindings)` (to its database repository, beside the database's token: a port suite's other side), `workerDatabaseUrl(base, run, worker)` (a test worker's copy of the test database), `resetDatabase(db, Object.values(Prisma.ModelName))` (every model's table emptied, Postgres' `TRUNCATE … CASCADE`: a spec's database before each test; structural, so `/testing` takes no Prisma either), `MemoryRefreshSessions` (the sessions' store in memory, `find(id)` reading one; `/sessions` exports it too, for a port binding's fake), and `boundRoute`, `checkedRequest` and `passes` for a `RouteCheck`'s spec. `routeUseCases(modules, options)` lists each route's use cases with their literals (`presentLiteral` for what the request gave), for a spec of the app's bindings.
- **The kit's internals a spec reads**: `subscribeAll` (a container's modules' subscriptions, for a handler spec's), `errorAnswer` and `domainErrorStatuses` (the error handler's answer and statuses, for a spec of the wire), `servedPath` (a route's path as Fastify serves it).

```ts
// test/util/runChecks.ts: the specs' observer, which the harnesses give every container
export const appRunChecks = runChecks(changeCheck({ eventKey: "resource.changed", exempt: ["LoginCommand"] }), routeErrorCheck(appModules, { user: (id) => ({ sub: id, role: id }) }));

// test/util/runChecks.setup.ts: a Vitest setup file
beforeAll(() => appRunChecks.ready());
afterEach(() => {
  expect(appRunChecks.failures(), "use case runs the run checks refuse").toEqual([]);
});

// test/util/portBindings.ts: every port's binding, which the harnesses bind
// (`@vite-ignore`: Vite can't analyse a template's import, and says so otherwise)
export const portBindings = () => findPortBindings({ dir: "src/modules", pattern: /^\w+\/database\/\w+\.ports\.ts$/, load: (path) => import(/* @vite-ignore */ `@modules/${path}`) });

// test/util/e2eApp.ts: the e2e specs' calls, beside the agent
const http = () => request(app.server);
const e2e = { http, ...e2eClient(apiRouteTables, http, { prefix: "/v1/" }) };

// an e2e spec
const book = await e2e.api.put("books/:id", { params: { id }, body });
expect(await e2e.refusal.post("books", { body })).toEqual({ status: 409, code: "book.titleTaken" });
const cover = await e2e.api.download("books/:id/cover", { params: { id } }); // { type, disposition?, bytes }

// test/modules/shared/moduleBoundaries.unit-spec.ts
it("Should keep every module to its uses", () => {
  expect(moduleBoundaries(appModules)).toEqual([]);
});
```

The failures wait on `globalThis`, so a setup file a runner loads again before each spec file (Vitest with `isolate: false`) and the harnesses that kept the first instance share them.

### Edit forms

```ts
// test/util/editGuards.ts: each case on the data the spec's beforeEach makes
export const itGuardsEdits = <Row, Fields>(route: string, edit: GuardedEdit<Row, Fields>) => {
  it.each(editGuardCases(edit))(`Should $name (${route})`, async ({ problems }) => {
    expect(await problems()).toEqual([]);
  });
};

// a module's spec
itGuardsEdits("updateBook", {
  form: bookForm,
  stored: () => ctx.books.findById(bookId(1)),
  send: (title: string, editFingerprint) => ctx.update.execute({ id: bookId(1), book: { title }, editFingerprint }),
  mine: "Dom Casmurro",
  theirs: "Quincas Borba",
  elsewhere: () => ctx.receive.execute({ id: bookId(1), copies: 2 }), // a change the form doesn't edit
});

// the port's suite, on the fake and on the database
expect(
  await savedAsReadProblems({
    stored: () => ctx.books.findById(bookId(1)),
    save: ({ updatedAt }) => ctx.books.save(book(1), updatedAt),
  }),
).toEqual([]);
```

### The sources and the database

Both read the app's files as text, from the folder its specs run in, so nothing is loaded and no database is needed:

```ts
// A write that breaks a unique index nothing maps answers a 500
expect(
  uniqueIndexProblems({
    migrations: "prisma/migrations",
    sources: "src/modules",
    unbreakable: { Order_number_key: "counted in the write's transaction" },
  }),
).toEqual([]);

expect(
  moduleSeamProblems({
    modules: "src/modules",
    schema: "prisma/schema",
    owners: { "shelf.prisma": "book", Counter: "counter" },
    allowed: {
      ports: { "auth -> user": "a login writes its account", "* -> counter": "…" },
      tables: { "rental -> bookItem": "…" },
      imports: { "user -> auth": "…" },
    },
  }),
).toEqual([]);
```

- `uniqueIndexProblems` runs through the migrations in order, with the indexes, constraints and tables they drop and rename. A partial unique index (`CREATE UNIQUE INDEX … WHERE`) is held as any other: under a name of its own it needs its own error, and one that replaces a full index under the same name keeps the error already mapped. An index counts as mapped when the sources name it, quoted or as a key; a name of the indexes' shape the migrations don't leave is a misspelt one, told by `names` (`Model_field_key` and `Model_pkey` by default).
- `moduleSeamProblems` takes a table's owner from the schema file it's in (`user.prisma` is `user`'s), or from `owners`, by file or by model. An import of a module's seam (`database/<x>Reads`, `<x>Writes`, `<x>.ports`) or from a fake closes no cycle. The layout is in the options (`shared`, `alias`, `clients`, `port`, `seam`, `fake`), the seed's by default. Raw SQL isn't read.
- Every exception says why, and one nothing needs any more is a problem too, so the lists only shrink. An app that finds many crossings on its first run lists them, and cuts them one by one.

### Finding every extra field

An app upgrading to the strict client may have answers that already carry more than their contract. Its suite stops at the first of each test, so let it list them all first, from every worker, into one file:

```ts
import { appendFileSync } from "node:fs";
e2eClient(apiRouteTables, http, { prefix: "/v1/", onExtraFields: (found) => appendFileSync("extraFields.txt", `${found}\n`) });
```

Run the e2e specs, read `sort -u extraFields.txt`, then for each field either leave it out of the answer (the use case's view names what it sends) or add it to the contract. Then take `onExtraFields` away, so the next one fails.

## Dependencies

- **Peers**, which the app installs and configures itself, one copy shared with the kit: `fastify`, `zod`, `fp-ts` (the app writes its pipelines with the same types), `pino` and `pino-http` (`createAppLog` builds the app's log on them), `@fastify/request-context` (registered by `serveApi`, read by the app).
- **Dependencies**, the plugins `serveApi` registers itself: `@fastify/helmet`, `@fastify/multipart`, `@fastify/rate-limit`, `@fastify/swagger`, `@fastify/swagger-ui`; `jsonwebtoken`, the sessions' (their options are the kit's own types); and `@elvis8899/kit-routes`, at the kit's version.
- `@types/node`, for the types of `Buffer` and `node:http`'s `Server`.
- **Optional peers**, installed only by an app that uses their entry: `@aws-sdk/client-s3` for `/storage/s3`, `prom-client` for `/metrics`, `pdfmake` (and `@types/pdfmake`) for `/pdf`.
- No Prisma: `/prisma` reads the shapes of Prisma's client and errors (Prisma 7 and its pg adapter), so an app on another database installs nothing for it.

## Development

From the repository's root: `bun run kit:build`, `bun run kit:test`. In this folder: `bun run build` (TypeScript 6, to `dist/`), `bun run typecheck` (TypeScript 7, the specs included), `bun run test` (100% coverage).
