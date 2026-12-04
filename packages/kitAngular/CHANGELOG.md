# @elvis8899/kit-angular

## 0.3.1

No changes in this release.

## 0.3.0

## 0.2.1

## 0.2.0

### Minor Changes

- 1e1ff97: `@elvis8899/kit-angular`, new: the Angular client for kit-routes' route tables. `ApiService` calls a route by its method and path (`api.put("books/:id", { params, body })`, `api.download`, multipart uploads), typed from the routes an app registers by declaration merging (`ApiRegister`), and answers an `ApiCall` whose type carries its route's error codes, which `detailsOf` reads. With it: `authInterceptor` and `errorInterceptor` (token, language, shared requests in flight, lost reads tried again, refresh and retry, the session's end, the error's text), `injectSaving` with `ErrorNotifier`, `orNull`, `isChangedMeanwhile`, `inLanguage`, `Logger`, the `appAuthSrc`, `matCellDef` typing and `appTemplateContext` directives, `objectUrlOf`, `injectIsSmallScreen`, `injectListLimit`, `offered`, `startFrom`, `pastedRows`, `ExplicitRouteReuseStrategy`, and `appBusy` in `@elvis8899/kit-angular/material`.
