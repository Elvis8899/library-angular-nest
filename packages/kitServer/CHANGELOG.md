# @elvis8899/kit-server

## 0.2.0

### Minor Changes

- ac32007: `@elvis8899/kit-server`, new: the API server on Fastify that serves kit-routes' route tables. A container without decorators (`injectable`, `factory`, `preparation`), modules (`defineModule`), use cases (`Command(Input)`, `Query(Input)`) run between the app's hooks (`RunHooks`), the pipelines' helpers (`perform`, `orFail`, `bindAll`, `inputsRTE`…), domain events (`DomainEventPublisher`, `onDomainEvent`, `afterCommand`) and errors (`domainError`, `changedMeanwhileError`, `HttpError`), routes bound to their use cases (`bindRoutes`, `bind`, `bindBy`, checks, rate limits, files and uploads) and `serveApi`, which serves them with their OpenAPI document and Swagger UI.

### Patch Changes

- @elvis8899/kit-routes@0.2.0
