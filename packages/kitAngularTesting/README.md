# @elvis8899/kit-angular-testing

Angular specs on Vitest: a small TestBed wrapper with [Spectator](https://github.com/ngneat/spectator)'s API (`createComponentFactory` and its kin), DOM matchers, and `apiTesting()`, a stand-in for [`@elvis8899/kit-angular`](../kitAngular/README.md)'s `ApiService` typed by the app's routes. Built with ng-packagr (Angular Package Format, partial compilation), for Angular 22 and Vitest 5 (Angular's `@angular/build:unit-test`).

```bash
bun add -D @elvis8899/kit-angular-testing
```

Peers: `@angular/core`, `@angular/common`, `@angular/platform-browser`, `rxjs`, `vitest`, `@elvis8899/kit-angular` and `@elvis8899/kit-routes` (types only).

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## Setup

In the test runner's setup file (`setupFiles` of `angular.json`'s `test` target):

```ts
// src/testSetup.ts
import { defineGlobalsInjections, domMatchers } from "@elvis8899/kit-angular-testing";

expect.extend(domMatchers);

defineGlobalsInjections({
  // Each test's module destroyed after it: its styles, overlays and subscriptions go with it
  teardown: { destroyAfterEach: true },
  providers: [provideNotifications()],
});
```

`defineGlobalsInjections({ imports, providers, mocks, teardown })` configures TestBed before every test of every spec file, before the spec's own factory does, as Spectator's does. The matchers' types come with the package (an augmentation of Vitest's `Matchers`).

## Components, hosts, directives, pipes, services

```ts
import { createComponentFactory, type Spectator } from "@elvis8899/kit-angular-testing";

describe("ListBooksComponent", () => {
  let spectator: Spectator<ListBooksComponent>;
  const createComponent = createComponentFactory({
    component: ListBooksComponent,
    imports: [TranslateModule.forRoot()],
    providers: [provideRouter([])],
    mocks: [BooksService], // each method a vi.fn()
  });

  beforeEach(() => {
    spectator = createComponent({ props: { status: "open" } });
  });

  it("Should save", () => {
    spectator.inject(BooksService).save.mockReturnValue(apiCall(of(book)));
    spectator.typeInElement("Dom Casmurro", "input[name='title']");
    spectator.click("button.save");
    expect(spectator.query("h2")).toHaveText("Dom Casmurro");
  });
});
```

- Factories: `createComponentFactory`, `createHostFactory` (the component in a template of the spec's, `hostProps`, `setHostInput`), `createDirectiveFactory`, `createPipeFactory`, `createServiceFactory`, `createInjectionContextFactory`. Each takes a type or options (`imports`, `providers`, `mocks`, `detectChanges: false`), configures TestBed before each test and answers the function that creates the subject; that function takes `providers` that replace their tokens' for one test, `props` (a component's inputs, by the class's name or the public one) and `detectChanges: false`.
- Queries: `query`, `queryAll`, `queryLast`, and `get`, `getAll`, which throw `Not found: <selector>` when they find nothing; by selector or by directive (`query(MarkDirective)`, `query("li", { read: MarkDirective })`). A selector looks in the subject's element, then in the whole document, where Material's overlays are; `{ root: true }` only in the document, `{ within: element }` only inside that element. What a selector finds is typed by its last compound's tag (`"form button.save"` an `HTMLButtonElement`). `text(selector)` and `texts(selector)` read texts as a person does (`textOf`).
- Actions, each running change detection after (the subject's, then the app's: overlays and root effects): `click`, `typeInElement`, `keydown`, `focus`, `blur`, `dispatchFakeEvent`, `triggerEventHandler`, `chooseOption(select, option)` (a `mat-select`'s or an autocomplete's option, by text or place), `setInput`, `detectChanges()`.
- The subject: `component`, `directive`, `service`, `hostComponent`, `element`, `fixture`, `debugElement`, `output(name)`, `inject(token)` (`inject(token, true)` from the subject's injector), `runInInjectionContext(fn)`.
- `createSpyObject(Type, template?)`: the type's methods as `vi.fn()`, its getters plain properties; `SpyObject<T>` its type, which `inject` answers.

The services' and injection contexts' spectators query the document, where what a service opens (a dialog, a snack bar) is.

## Matchers

`toExist`, `toHaveText`, `toContainText`, `toHaveExactText`, `toHaveExactTrimmedText`, `toHaveClass`, `toHaveAttribute`, `toHaveValue`, `toBeDisabled`, `toBeChecked`, on what a query answers: an element, a list of them, or null (a selector string is refused: query it first). `toHaveText` reads the text as a person does (spaces and line breaks collapsed, trimmed) and matches **the whole text**, as Playwright's does; Spectator's matched a part of it, which is `toContainText` here. Given an array, the text and value matchers expect one per element, in order.

## apiTesting

The app's routes are the ones it registered for `ApiService` (kit-angular's `ApiRegister`), so a spec names a route as `"METHOD path"`:

```ts
import { apiError, apiTesting } from "@elvis8899/kit-angular-testing";

const api = apiTesting();
const createComponent = createComponentFactory({ component: BooksComponent, providers: [api.provider] });

beforeEach(() => api.reset());

it("Should save the book", () => {
  api.answer("GET books", [book()]).answer("PUT books/:id", ({ params, body }) => ({ ...book(), id: params.id, ...body }));
  const spectator = createComponent();
  // …
  expect(api.lastSent("PUT books/:id")).toEqual({ params: { id: "b1" }, body: { title: "Dom Casmurro" } });
});
```

- `answer(route, value | (request) => value | Observable)`: the route's answer from now on (a route answering nothing needs none; a `content` route answers a `Blob`, whichever its method: `api.answer("POST documents/preview", ({ body }) => new Blob([body.text]))` for `downloadPost`). `fail(route, error?)` fails it (`apiError(status, body)`, a 500 by default). `fn(route, answer?)`: a `vi.fn()` answering it, for Vitest's call matchers, kept across `reset()`.
- `sent(route)`, `lastSent(route)`, `lastOptions(route)`, `routes()`, `clearCalls()`, `reset()`. A call to a route with no answer throws `apiTesting: no answer for <route>`.
- A call is sent when it's subscribed to, as with `HttpClient`: only then is it kept, answered and its mock called, and again for each subscription. So a Save that forgets to subscribe fails its spec. A spec that checks what a screen sent must let the screen (or the spec) subscribe first.
- Every route, answer and request is typed by the registered routes: a misnamed route or a wrong field doesn't compile.

`apiCall(of(x))`: an Observable typed as an `ApiCall` that may fail with any code, for a spec that mocks a service whose methods answer `ApiCall`s (a plain Observable lacks the codes its type carries).

## Edit forms

`expectStaysWhenRefused({ put, save, notify, close?, editFingerprint, code })` tries an edit form whose record someone else changed meanwhile: the route (`put`, its `api.fn("PUT books/:id")`) refuses as kit-server's `editGuard` does, with the app's `code`, and the form must have sent the fingerprint it opened with, stayed open (`close`, its mock, not called) and shown the API's message (`notify.errorMessage`). Change the form first, then call it; an app wraps it with its own code.

```ts
expectStaysWhenRefused({ put: update, save: () => spectator.click("button[name='save']"), notify, close, editFingerprint: "as-read", code: "edit.changedMeanwhile" });
```

## The browser

- `screenSizeTesting()`, in a `describe`: `providers: [screenSize.provider]` stands in for the `BreakpointObserver` kit-angular's `injectIsSmallScreen` asks; each test starts on a desk, `screenSize.small()` makes it a phone and `small(false)` a desk again.
- `catchSavedFiles()`, in a test: catches what the screens save until it ends, instead of the browser; `saved()` is the last file's `name` and `blob` (a blank name for one opened). An Excel one reads back with `readXlsx(new Uint8Array(await saved().blob.arrayBuffer()))`.
- `chartTesting()`, in a `describe`, from `@elvis8899/kit-angular-testing/charts` (it needs `echarts`): draws `app-chart` at once, with ECharts loaded and the chart 600 by 320 pixels, as the test DOM lays nothing out; `resize({ width, height })` changes its container.
- `blockStorage()`: `localStorage` refuses every read and write, as a browser that blocks it, until `vi.unstubAllGlobals()` (in the spec's `afterEach`).

## Row actions

`rowActionNames(spectator, row)` names what a row's ⋮ menu (kit-angular's `app-row-actions`) offers, none without one, and `clickRowAction(spectator, row, name)` picks an item; `row` is its element or a selector.

## Development

From the repository's root: `bun run kit:build` (kit-angular first, which this package imports), `bun run kit:test`. In this folder: `bun run build` (ng-packagr, to `dist/`, the package npm gets: `publishConfig.directory`), `bun run typecheck` (TypeScript 6, the specs included), `bun run test` (100% coverage). The specs call `src/testing/specRoutes.ts`'s routes, registered as an app registers its own, and `src/testing/testSetup.ts` sets them up as an app's setup does.
