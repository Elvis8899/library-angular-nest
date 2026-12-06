// The server's interface, by what an app does with it. The files' other
// exports (the routes' registration, the OpenAPI document's pieces, the
// error answers' internals) are the kit's own and may change in any release.

// fp-ts, by its modules' usual names
export * from "./application/monads.js";

// Modules and the container
export {
  defineModule,
  joinModules,
  type AppModule,
} from "./application/appModule.js";
export {
  Container,
  dependenciesOf,
  factory,
  injectable,
  tokenOf,
  type Class,
  type ContainerOptions,
  type OnClose,
  type OnInit,
  type Provider,
  type Token,
  type Tokens,
} from "./application/container.js";
export { preparation, type Preparation } from "./application/preparation.js";

// Use cases and their runs
export { recordingOf, type Recording } from "./application/recording.js";
export {
  RunHooks,
  logReceived,
  type RunEnd,
  type RunEnded,
  type RunHook,
  type RunStart,
} from "./application/runHooks.js";
export {
  Command,
  CommandUseCase,
  Query,
  QueryUseCase,
  UseCase,
  UseCaseHandler,
  given,
  nothingChangedRTE,
  publishRTE,
  runNameOf,
  useCaseRunContext,
  type CommandBase,
  type QueryBase,
  type RunEvents,
  type UseCaseEnv,
} from "./application/useCase.js";
export { useCaseProviders } from "./application/useCase.providers.js";
export {
  UseCaseObserver,
  observedRuns,
  type UseCaseRun,
} from "./application/useCaseObserver.js";
export { useCaseRuntime, type RunParts } from "./application/useCaseRuntime.js";
export {
  UseCases,
  isUseCase,
  run,
  type AnswerOf,
  type InputOf,
  type Run,
  type UseCaseClass,
} from "./application/useCases.js";

// A pipeline's steps
export { executeTask, executeTasks } from "./application/executeTask.js";
export { fromInputRE, inputRTE, inputsRTE } from "./application/fromInput.js";
export { loggerOnLeftR } from "./application/handleLog.js";
export { noop } from "./application/noop.js";
export {
  allRTE,
  bindAll,
  orConflict,
  orFail,
  perform,
  type Step,
  type Steps,
} from "./application/perform.js";
export {
  validateFromUnknown,
  validateWith,
} from "./application/validateWith.js";

// Domain events
export {
  afterCommand,
  announcedRuns,
  type CommandDone,
} from "./events/afterCommand.js";
export { DomainEventPublisher } from "./events/domainEventPublisher.js";
export type {
  AnyDomainEvent,
  DomainEvent,
  DomainEvents,
  EventKey,
  PayloadOf,
} from "./events/domainEvents.js";
export { onDomainEvent } from "./events/onDomainEvent.js";
export { subscribeAll, type Subscription } from "./events/subscriptions.js";

// Errors
export {
  DomainError,
  DomainErrorKindEnum,
  changedMeanwhileError,
  domainError,
  type ChangedMeanwhileDomainError,
  type DomainErrorClass,
  type DomainErrorOptions,
  type ErrorText,
} from "./domain/domain.errors.js";
export { documentedCodes } from "./http/documentedErrors.js";
export {
  domainErrorBody,
  domainErrorStatuses,
  errorAnswer,
  type ErrorAnswer,
} from "./http/errorAnswers.js";
export {
  HttpError,
  forbidden,
  tooManyRequests,
  unauthorized,
  unprocessable,
} from "./http/httpError.js";

// HTTP: the routes bound to use cases, and the API serving them
export {
  bind,
  bindBy,
  bindRoutes,
  useCasesOf,
  type Binding,
  type BindingOptions,
  type Bindings,
  type BoundRoute,
  type CheckClass,
  type ChosenBinding,
  type DocumentedStatus,
  type FileContent,
  type ParamDoc,
  type RouteCheck,
  type RunBinding,
  type UseCaseBinding,
} from "./http/bindRoutes.js";
export type { ApiInfo, ExtraPaths } from "./http/openApiDocument.js";
export { servedPath } from "./http/registerRoutes.js";
export {
  serveApi,
  type Api,
  type ApiOptions,
  type Attached,
} from "./http/serveApi.js";
export { readUpload, type Upload } from "./http/upload.js";

// Infrastructure
export { Clock, SystemClock } from "./clock/clock.js";
export { clockProviders } from "./clock/clock.providers.js";
export { Logger } from "./logger/logger.js";
export { RealUUIDGeneratorService } from "./uuid/realUUIDGenerator.service.js";
export { UUID } from "./uuid/uuid.js";
export { uuidProviders } from "./uuid/uuid.providers.js";
