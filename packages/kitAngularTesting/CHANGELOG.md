# @elvis8899/kit-angular-testing

## 0.3.1

No changes in this release.

## 0.3.0

## 0.2.1

## 0.2.0

### Minor Changes

- eff1891: `@elvis8899/kit-angular-testing`, new: Angular specs on Vitest. A TestBed wrapper with Spectator's API (`createComponentFactory`, `createHostFactory`, `createDirectiveFactory`, `createPipeFactory`, `createServiceFactory`, `createInjectionContextFactory`, `createSpyObject`, `defineGlobalsInjections`), whose queries ask the DOM (the subject's element, then the document's overlays), typed by the selector's tag, with `text`, `texts` and `chooseOption`; DOM matchers for `expect.extend(domMatchers)` (`toHaveText` the whole text, spaces collapsed, `toContainText` a part, `toExist`, `toHaveClass`, `toHaveAttribute`, `toHaveValue`, `toBeDisabled`, `toBeChecked`…); `apiTesting()`, kit-angular's `ApiService` for a spec, typed by the app's registered routes; and `apiCall(of(x))` for a mocked service's `ApiCall`.
