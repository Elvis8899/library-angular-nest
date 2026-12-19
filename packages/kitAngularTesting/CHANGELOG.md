# @elvis8899/kit-angular-testing

## 0.9.0

### Minor Changes

- 2db24e6: A guard against a save over someone else's change (kit-server's README, "Edits over someone else's change"). `editGuard({ changed })`, made once with the app's error, gives `editedForm(Request)<Record>({ … })`, the fields an edit form covers, whose `fingerprint` the record's answer carries and whose `guard` refuses a save when they're no longer what the form opened; `takeAsRead`, for the write that takes the row only as read, and `ifAsRead` for its fake. kit-routes' `editFingerprint` and `editQuery` carry the fingerprint; `editGuardCases` and `savedAsReadProblems` (`/testing`) and kit-angular-testing's `expectStaysWhenRefused` are its specs. Nothing changes for an app that doesn't use it.

  An app bringing the guard to screens people have open takes their saves without a fingerprint for one deploy: `acceptMissing: true` and `editQuery(…).partial()`, both gone in the next. An app with the same guard of its own keeps the fingerprints its open tabs hold: what's hashed is the same. It deletes its copy, makes its guard from `editGuard`, and:

  - `guardIn(opened, before, recordOf)` is `guard(opened, before, recordOf)`;
  - `ifAsRead` takes the revision held, `this.rows.get(id)?.updatedAt`, not the row;
  - a form that doesn't cover its request doesn't load, so a spec that checks it goes.

### Patch Changes

- Updated dependencies [0b1acae]
- Updated dependencies [58a50a2]
- Updated dependencies [2db24e6]
- Updated dependencies [0592168]
  - @elvis8899/kit-angular@0.9.0
  - @elvis8899/kit-routes@0.9.0

## 0.8.0

### Patch Changes

- @elvis8899/kit-angular@0.8.0
  - @elvis8899/kit-routes@0.8.0

## 0.7.0

### Minor Changes

- c8a60da: Charts, in an entry of their own, `@elvis8899/kit-angular/charts` (the README's "Charts"): `app-chart`, `ChartData`, `chartSheet`, `loadCharts`, and `CHART_PALETTE` for an app's own colours. ECharts is an optional peer (`echarts`, `^6.1.0`) that an app that imports the entry installs, and it loads with the first chart shown. A screen reader gets the figures as a table, which is also what's shown when ECharts can't load. Printed, a chart is drawn anew in the light colours, its series named.

  - `KitTexts.chart` (`pickOne`, `category`, `notes`) is optional: an app with no charts changes nothing;
  - `BrowserLogin.accountId` is a signal of the login's account, which the series chosen are remembered by;
  - kit-angular-testing: `chartTesting`, in an entry of its own, `@elvis8899/kit-angular-testing/charts`.

- 1d4a553: Saving, printing and Excel files, two new entries that nothing in the first bundle needs (the README's "Files and printing"):

  - `@elvis8899/kit-angular/files`: `saveFile`, `openFile`, `printDocument`, `drawnPrintDocument`, `printAs`, `escapeHtml`. No peer of its own;
  - `@elvis8899/kit-angular/xlsx`, with the optional peer `fflate` (`^0.8.2`), which an app that imports it installs: `saveSheets`, `sheetOf`, `dayCell`, `momentCell`, `writeXlsx`, `readXlsx`. What starts with `=`, `+`, `-` or `@` stays text;
  - `/i18n`: `dayFormat` and `momentFormat`, the `date` pipe's days and moments for text built in TypeScript;
  - kit-angular-testing: `catchSavedFiles`, the files a spec's screens saved.

### Patch Changes

- Updated dependencies [50ba7e3]
- Updated dependencies [8b1e43b]
- Updated dependencies [c8a60da]
- Updated dependencies [1d4a553]
- Updated dependencies [837dcfe]
- Updated dependencies [0ff4e4f]
- Updated dependencies [bacbf3a]
- Updated dependencies [0ff4e4f]
- Updated dependencies [9ce8d08]
- Updated dependencies [ba7dc69]
- Updated dependencies [2449c23]
- Updated dependencies [a08622b]
  - @elvis8899/kit-angular@0.7.0
  - @elvis8899/kit-routes@0.7.0

## 0.6.1

No changes in this release.

## 0.6.0

### Minor Changes

- 622ce51: `apiTesting()` sends a call only when it's subscribed to, as `HttpClient` does: until then it isn't kept (`sent`, `lastSent`, `lastOptions`, `routes`), answered, nor given to its mock (`fn`), and each subscription sends it again. A screen that makes a call and forgets to subscribe, which saves nothing, passed its spec; now it fails. A call to a route without an answer still throws at once.

  What an app changes: a spec that calls `api.service` (or a service of its own) and checks `api.sent(…)` without subscribing subscribes first (`await firstValueFrom(call)`); one that fails on a screen found a request that is never sent. A call subscribed to twice (two `async` pipes, a `toSignal` beside a `subscribe`) now counts twice, as it's sent twice.

- bf9c922: The dialogs' pieces, in `@elvis8899/kit-angular/dialogs` (the README's "Dialogs"): `StronglyTypedDialog`, `TypedDialog` and `opener` with what it answers (`saved`, `valueOr`, `valueOrNull`, `closed`), `ConfirmDialog` (with `details`, its dismiss saying Back), and the changes not saved: `provideUnsavedChanges({ layers })`, which asks before a click outside, Escape or Back drops what was changed in a dialog or on a page, with the `unsavedChangesGuard` and `HasUnsavedChanges` the routes use. kit-angular-testing has `rowActionNames` and `clickRowAction` for `app-row-actions`.

  An app deletes its copies, gives `KitTexts.unsavedChanges` its texts and puts `provideUnsavedChanges()` in its config, naming its own layers that close on Escape. To leave without asking once the login ended, it provides `{ provide: BrowserLogin, useExisting: CredentialsService }`. `.destructive` in an app's theme is needed only for its own buttons.

- edb6c76: The screen pieces every app copied are the kit's, with the selectors and inputs they had (the README's "Screen pieces", and "Styles" for the CSS variables they read):

  - in `@elvis8899/kit-angular/material`: `app-page-header` (with `titleParams`, the ⓘ `hint` and the actions `appPageMore` folds into a ⋮ menu on a phone), `*appLoaded` and `app-load-state`, `app-row-actions`, `app-dialog-actions` (`closeOnly`, and open while `busy`), `[appHint]`, `app-info-hint` and `app-theme-toggle`;
  - in `@elvis8899/kit-angular/table`: `app-customized-table`;
  - in `@elvis8899/kit-angular/forms`: `app-form-card` and `app-suggestions`;
  - in the main entry: `PaginatedDataSource`, `pageQuery` and the page requests' types, `ThemeService` with `DEFAULT_THEME` (the choice until the user makes one), `matching`, `[appSelectOnFocus]`, `[appScrollArea]`, `readPreference`, `readPreferenceText` and `writePreference`;
  - in kit-angular-testing: `screenSizeTesting()` (a phone or a desk for `injectIsSmallScreen`) and `blockStorage()`.

  An app deletes its copies and imports these, after `provideKitTexts` (the `i18n` entry). What differs from the copies: an `appPageMore` button hides itself, so the app's `.page-header-folded .page-more` style and both classes go; `ThemeService` stores every choice, the system's included, and sets `light dark` on `<html>` for it. `@angular/forms` is a new optional peer (Material's own), and `@angular/cdk` a peer of kit-angular-testing.

### Patch Changes

- Updated dependencies [570da6f]
- Updated dependencies [354ba8e]
- Updated dependencies [a123ed1]
- Updated dependencies [bf9c922]
- Updated dependencies [cb18354]
- Updated dependencies [edb6c76]
- Updated dependencies [8a91da9]
- Updated dependencies [65446ab]
  - @elvis8899/kit-angular@0.6.0
  - @elvis8899/kit-routes@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [77cf4f1]
- Updated dependencies [77cf4f1]
- Updated dependencies [77cf4f1]
  - @elvis8899/kit-angular@0.5.0
  - @elvis8899/kit-routes@0.5.0

## 0.4.0

### Minor Changes

- 4830ee9: `apiTesting()` stands in for kit-angular's new `ApiService.downloadPost`: a POST `content` route answers a `Blob` as a GET one does, and its calls are kept like the others', so a screen's spec answers its preview with `api.answer("POST documents/preview", ({ body }) => new Blob([…]))` or `api.fn("POST documents/preview")` instead of mocking a service of its own.
- c53f4a8: Move every kit package to 0.4.0 together, in every `package.json` that lists one (the backend's, the frontend's and the contracts package's), in one commit, then check `bun pm ls --all` shows one kit-routes: a kit-server 0.4 beside contracts still on kit-routes 0.3 installs two copies of its named contracts' registry, and Swagger's `$ref`s point nowhere. An app on an older version applies every release's migration on the way, 0.3.1's plugin majors included (`@fastify/rate-limit` 11, `@fastify/swagger-ui` 6): the steps are in the repository's `packages/README.md`, "Upgrading an app".

  kit-angular's peer on kit-routes, and kit-angular-testing's on kit-angular and kit-routes, are `^0.4.0`, no longer `>=0.1.0 <1.0.0`: 0.4.0 imports types only kit-routes 0.4.0 has, which with `skipLibCheck` an older one would have turned into `any` without an error. Each later minor moves them with it (`^0.5.0`), so the installer warns until the kit packages match.

## 0.3.1

No changes in this release.

## 0.3.0

## 0.2.1

## 0.2.0

### Minor Changes

- eff1891: `@elvis8899/kit-angular-testing`, new: Angular specs on Vitest. A TestBed wrapper with Spectator's API (`createComponentFactory`, `createHostFactory`, `createDirectiveFactory`, `createPipeFactory`, `createServiceFactory`, `createInjectionContextFactory`, `createSpyObject`, `defineGlobalsInjections`), whose queries ask the DOM (the subject's element, then the document's overlays), typed by the selector's tag, with `text`, `texts` and `chooseOption`; DOM matchers for `expect.extend(domMatchers)` (`toHaveText` the whole text, spaces collapsed, `toContainText` a part, `toExist`, `toHaveClass`, `toHaveAttribute`, `toHaveValue`, `toBeDisabled`, `toBeChecked`…); `apiTesting()`, kit-angular's `ApiService` for a spec, typed by the app's registered routes; and `apiCall(of(x))` for a mocked service's `ApiCall`.
