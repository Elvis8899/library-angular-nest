# @elvis8899/kit-routes

An API's routes declared once, with [Zod](https://zod.dev) 4: the server serves each route from its declaration and the client calls it by its method and path, both typed from the same schemas. It depends on nothing but `zod` (a peer dependency), and ships as ESM with its types.

```bash
bun add @elvis8899/kit-routes zod
```

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## What it holds

- **Routes**: `route.get | post | put | delete(path, spec)`, `oneOf(X, Y)`, and the types read from a route: `RouteRequest` (what a client sends), `RouteAnswer` (what it receives), `RouteCall` (what the server's binding receives: path parameters and query string as text), `RouteSent` (what the server's handler returns, `Date`s before JSON), `RouteErrorCode` (the codes a route's `errors` list), `PathParams`, `RouteTable` and `ApiRoutesOf` (every route by `"METHOD path"`).
- **Addressing**: how a client names a route, by its method and path over the routes by `"METHOD path"` (`RouteMap`): `PathOf<M, Routes>` (the JSON routes' paths with a method; `PathOf<M, Routes, true>` keeps those answering a file's bytes, for a refusal), `ContentPathOf<M, Routes>` (those answering a file's bytes), `RouteAt<M, P, Routes>`, `IsContent<R>` and `CallRequestOf<R, FileT>` (a route's request with an upload's file as the client holds one). kit-angular's `ApiService` and kit-server's e2e client are both typed by them.
- **Named contracts**: `contract(schema, { id, description })` names a schema for the OpenAPI document; `contracts` is the registry, `contractSchemas()` the OpenAPI 3.0 components of the contracts registered so far (a schema registers as its file loads, so a spec reading them loads the files it expects, with a side-effect `import "…/schemas";` when it imports nothing else of them) (kit-server's document writes the rest: `contractRef`, `contractList` and `contractQuery` are deprecated and leave in a later minor).
- **Wire helpers**: `Timestamp` (an ISO string on the wire, a `Date` on the server), `Sent<X>`, `page(item)` and `Page<Item>`, `PageQuery`, `optionalParam`, `QueryString<X>` and `QueryParams<X>` (a query string as the server receives it and as a client sends it).
- **Edits**: `editFingerprint(description)`, what a record's answer says its edit form opened with, and `editQuery(description)`, the query string its save sends it back in, so the API refuses one over someone else's change (kit-server's `editGuard`). The descriptions are the app's; `.partial()` lets a save leave it out.
- **Errors**: `ErrorCode` (`<module>.<what>`), `ApiErrorBody`, and the interfaces an app merges into: `ErrorDetailsOf` (what some codes send as `details`) and `ErrorLocales` (the languages an error's `messages` are written in).

The page helpers' descriptions, which the OpenAPI document shows, are in Portuguese.

## Usage

An app keeps its contracts in a package of its own (`@my-app/contracts`) and builds them on the kit. A domain declares its schemas and its route table:

```ts
// book/schemas.ts
import { z } from "zod";
import { contract, page, Timestamp } from "@elvis8899/kit-routes";

export const BookRequest = contract(z.object({ title: z.string().min(1) }), { id: "BookRequest", description: "A book's details" });
export type BookRequest = z.input<typeof BookRequest>;

export const BookResponse = contract(z.object({ id: z.guid(), title: z.string(), addedAt: Timestamp }), { id: "BookResponse" });
export const BookPage = contract(page(BookResponse), { id: "BookPage" });
```

```ts
// book/routes.ts
import { optionalParam, PageQuery, route } from "@elvis8899/kit-routes";
import { z } from "zod";
import { BookPage, BookRequest, BookResponse } from "./schemas.js";

export const BookQuery = PageQuery.extend({
  available: optionalParam(z.stringbool()),
});

export const bookRoutes = {
  books: route.get("books", { query: BookQuery, answers: BookPage }),
  book: route.get("books/:id", { answers: BookResponse, errors: ["book.notFound"] }),
  addBook: route.post("books", {
    body: BookRequest,
    answers: BookResponse,
    status: 201,
    errors: [["book.titleTaken", "details.bookId: the book with that title"]],
  }),
  removeBook: route.delete("books/:id", { status: 204, errors: ["book.notFound"] }),
};
```

All the tables together give the client its routes by `"METHOD path"`:

```ts
// apiRoutes.ts
import type { ApiRoutesOf } from "@elvis8899/kit-routes";
import { bookRoutes } from "./book/routes.js";
import { userRoutes } from "./user/routes.js";

export const apiRouteTables = { book: bookRoutes, user: userRoutes };
export type ApiRoutes = ApiRoutesOf<typeof apiRouteTables>;
```

The types follow from the routes:

```ts
import type { RouteAnswer, RouteCall, RouteErrorCode, RouteRequest, RouteSent } from "@elvis8899/kit-routes";

type Add = ApiRoutes["POST books"];
RouteRequest<Add>; // { body: { title: string } }
RouteAnswer<Add>; // { id: string; title: string; addedAt: string }
RouteSent<Add>; // { id: string; title: string; addedAt: Date }
RouteErrorCode<Add>; // "book.titleTaken"

type List = ApiRoutes["GET books"];
RouteRequest<List>; // { query?: { page?: number; limit?: number; available?: boolean } }
RouteCall<List>; // { query: { page?: string; limit?: string; available?: string } }
```

An app's error details and languages are declaration merging, once, in its contracts:

```ts
// errors.ts
export {};

declare module "@elvis8899/kit-routes" {
  interface ErrorDetailsOf {
    "book.titleTaken": { bookId: string };
  }
  interface ErrorLocales {
    "pt-BR": true;
    "en-US": true;
  }
}
```

`ApiErrorBody<"book.titleTaken">` then has `details?: { bookId: string }` and `messages: { "pt-BR": string; "en-US": string }`. With no `ErrorLocales`, an error's body has no `messages`.

A client addresses a route by its method and path:

```ts
import type { CallRequestOf, ContentPathOf, PathOf, RouteAt } from "@elvis8899/kit-routes";

PathOf<"GET", ApiRoutes>; // "books" | "books/:id"
PathOf<"DELETE", ApiRoutes, true>; // "books/:id", and a file route's path too
ContentPathOf<"GET", ApiRoutes>; // the paths answering a file's bytes ("books/:id/cover")
RouteAt<"POST", "books", ApiRoutes>; // typeof bookRoutes.addBook
CallRequestOf<ApiRoutes["PUT books/:id/cover"], File>; // { params: { id: string }; upload: { …fields; file: File } }
```

The registry is a module-level value: the app and the kit must load one copy of the kit (and of `zod`), as a workspace or a deduplicated install does.

## Development

From the repository's root: `bun run kit:build`, `bun run kit:test`. In this folder: `bun run build` (TypeScript 6, to `dist/`), `bun run typecheck` (TypeScript 7, the specs included), `bun run test` (100% coverage).
