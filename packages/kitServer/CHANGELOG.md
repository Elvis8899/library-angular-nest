# @elvis8899/kit-server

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
