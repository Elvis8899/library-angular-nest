# @elvis8899/kit-server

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
