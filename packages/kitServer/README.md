# @elvis8899/kit-server

An API server on [Fastify](https://fastify.dev) 5 that serves the route tables of [`@elvis8899/kit-routes`](../kitRoutes/README.md): each route bound to a use case (a command or a query written as an [fp-ts](https://gcanti.github.io/fp-ts/) pipeline), run between the app's hooks, over a small container. No decorators, no reflection: a class lists what it takes. Ships as ESM with its types.

```bash
bun add @elvis8899/kit-server @elvis8899/kit-routes zod fastify fp-ts pino pino-http @fastify/request-context
```

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## What it holds

- **Container**: `Container` (one instance per token, built on first use; `init()`/`close()` run `onInit`/`onClose` in dependency order), `injectable(Class, [deps])` (what a constructor takes, checked against its parameters), `factory(token, [deps], fn)`, `preparation(base, [deps], fn)` (what every instance of a base gets once built, beside a use case's run, which every container gives it), `Provider`, `Token`.
- **Modules**: `defineModule({ name, providers, uses, routes, subscriptions })`, `joinModules`.
- **Use cases**: `Command(Input)<Answer>` and `Query(Input)<Answer>` (the input's Zod schema, parsed before the pipeline runs: a 422 named for the use case when it doesn't parse), `given<T>()` for a field taken as is, `pipeline(input)` answering an `RTE.ReaderTaskEither<UseCaseEnv, Error, Answer>`, `logged(input)` for what the logs keep, `recordingBy(userId)` (the clock read once, new ids); `UseCases.execute(run(X, input))` runs one from anywhere. `useCaseRuntime([tokens], (...deps, { events, observer }) => hooks)` gives what their runs take besides the app's logger, publisher and clock: `UseCases`, a silent `UseCaseObserver`, the UUIDs and the app's `RunHooks`; every container prepares the use cases it builds with it (`useCaseRunContext`, applied by default).
- **Run hooks**: `RunHooks` (the app's hooks, in order, `useCaseRuntime`'s: each starts before the pipeline and ends, awaited, before the run answers), `logReceived`, `observedRuns(observer)`, `announcedRuns(publisher)` (a command's `afterCommand` subscribers).
- **Pipeline helpers**: the fp-ts modules (`FPF`, `RTE`, `TE`, `E`, `O`, …), `perform(port).method(…)` (a port's TaskEither methods as logged steps), `orFail`, `orConflict`, `allRTE`, `bindAll`, `inputRTE`, `inputsRTE`, `validateWith`, `executeTask`, `executeTasks`, `publishRTE`, `nothingChangedRTE`.
- **Events**: `DomainEventPublisher` (each event checked against the app's schema, subscribers awaited, their errors logged), `onDomainEvent(key, Provider, handle)`, `afterCommand(Command, Provider, handle)`, and the `DomainEvents` interface an app merges its events into.
- **Errors**: `domainError(kind, code, text)` and `changedMeanwhileError(code, text)` (one class per error, a `DomainErrorClass` of `DomainError`s; the code's HTTP status comes from its kind), `HttpError` with `unauthorized()`, `forbidden()`, `unprocessable()`, `tooManyRequests()`.
- **HTTP**: `bindRoutes(tag, routes, bindings)` (every route of a table bound: its OpenAPI texts, `public`, `checks`, `rateLimit`, `headers`, and `run: bind(UseCase, (call, request) => input)` or `bindBy({...}, choose)`), `RouteCheck`, the `BindingOptions` interface an app merges its own binding fields into, `serveApi(options)` (which writes the OpenAPI document), `readUpload(request, maxBytes)`, `FileContent` for a route answering a file's bytes (served under its `name` to open in the browser, or without one as it is).
- **Infrastructure**: `Logger` (pino, its lines carrying the request being answered), `Clock` with `SystemClock(timeZone)` and `clockProviders(timeZone)`, `RealUUIDGeneratorService` and `uuidProviders`, `UUID`.

The OpenAPI document's fixed texts (an error body's fields, a file's answer) are in Portuguese.

The index exports only these, by what an app does: the routes' registration, the OpenAPI document's pieces and the error answers' internals are the kit's own, and change without a breaking release.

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
import { clockProviders, defineModule, DomainEventPublisher, factory, Logger, logReceived, serveApi, unauthorized, useCaseRuntime } from "@elvis8899/kit-server";
import { pinoHttp } from "pino-http";
import { z } from "zod";
import { bookModule } from "./book/book.module.js";

const requestLog = pinoHttp();
const AppEvent = z.object({ eventKey: z.string(), payload: z.unknown() });

const sharedModule = defineModule({
  name: "shared",
  providers: [
    { provide: Logger, useValue: new Logger(() => requestLog.logger) },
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
  requestLog,
  info: { title: "Library", version: "1.0" },
});
await api.listen(3000, "0.0.0.0");
```

Swagger UI is at `/swagger/` (`swaggerPath`), its document at `/swagger/json`. `serveApi` also takes `override` (replace providers before any is built: an e2e spec's stand-ins), `onChecked` (once a request passed its checks), `setup` (the app's own hooks and routes), `attach` (what shares the HTTP server, such as sockets), `extraPaths`, `trustProxy` and `locales`.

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

## Dependencies

- **Peers**, which the app installs and configures itself, one copy shared with the kit: `fastify`, `zod`, `fp-ts` (the app writes its pipelines with the same types), `pino` and `pino-http` (the app builds its request logger; the kit only reads their types), `@fastify/request-context` (registered by `serveApi`, read by the app).
- **Dependencies**, the plugins `serveApi` registers itself: `@fastify/helmet`, `@fastify/multipart`, `@fastify/rate-limit`, `@fastify/swagger`, `@fastify/swagger-ui`; and `@elvis8899/kit-routes`, at the kit's version.
- `@types/node`, for the types of `Buffer` and `node:http`'s `Server`.

## Development

From the repository's root: `bun run kit:build`, `bun run kit:test`. In this folder: `bun run build` (TypeScript 6, to `dist/`), `bun run typecheck` (TypeScript 7, the specs included), `bun run test` (100% coverage).
