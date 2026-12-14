# @elvis8899/kit-angular-testing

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
