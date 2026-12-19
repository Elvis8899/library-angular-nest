// The server's interface, by what an app does with it. The files' other
// exports (the routes' registration, the OpenAPI document's pieces, the
// error answers' internals) are the kit's own and may change in any release;
// what only specs read is in @elvis8899/kit-server/testing, a login's
// sessions in /sessions, the Prisma helpers in /prisma, the files users
// upload in /storage, the metrics in /metrics and the audit in /audit.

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
  factory,
  injectable,
  type Class,
  type ContainerBoundaries,
  type ContainerOptions,
  type OnClose,
  type OnInit,
  type Provider,
  type Token,
  type Tokens,
} from "./application/container.js";
export { type ModuleRuleOptions } from "./application/moduleRule.js";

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
  type CommandBase,
  type QueryBase,
  type RunEvents,
  type UseCaseEnv,
} from "./application/useCase.js";
export {
  UseCaseObserver,
  observedRuns,
  type UseCaseRun,
} from "./application/useCaseObserver.js";
export { useCaseRuntime, type RunParts } from "./application/useCaseRuntime.js";
export {
  UseCases,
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
export type { Subscription } from "./events/subscriptions.js";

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
// Saves over someone else's change, refused
export {
  editGuard,
  inOrder,
  type EditGuard,
  type EditGuardOptions,
  type EditedFields,
  type EditedForm,
  type Revision,
} from "./domain/editGuard.js";
export { domainErrorBody } from "./http/errorAnswers.js";
export {
  HttpError,
  forbidden,
  tooManyRequests,
  unauthorized,
  unprocessable,
} from "./http/httpError.js";

// HTTP: the routes bound to use cases, and the API serving them
export {
  attemptKey,
  attemptLimit,
  type AttemptLimitOptions,
} from "./http/attemptLimit.js";
export {
  bind,
  bindBy,
  bindRoutes,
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
export {
  serveApi,
  type Api,
  type ApiOptions,
  type Attached,
} from "./http/serveApi.js";
export { parseTrustProxy } from "./http/trustProxy.js";
export { readUpload, type Upload } from "./http/upload.js";

// Repositories: a port's adapters, its fake's rows, its unique keys
export { FakeRows } from "./database/fakeRows.js";
export {
  PageRequestSchema,
  type PageRequest,
  type PaginatedQueryParams,
} from "./database/pageRequest.js";
export {
  portBindings,
  type PortBinding,
  type PortBindingOf,
  type PortBindings,
} from "./database/portBindings.js";
export {
  loadPage,
  validateMaybeRow,
  validateRows,
  type PageSource,
  type PageWindow,
  type Paginated,
  type RowValidator,
} from "./database/rows.js";
export {
  afterWrite,
  clashOf,
  ensureFree,
  repeatedKey,
  scoped,
  uniqueKeys,
  type Clash,
  type Probe,
  type UniqueKey,
  type UniqueKeys,
} from "./database/uniqueKeys.js";
export {
  UnknownException,
  unknownException,
} from "./database/unknownException.js";

// Files
export { csvDay, csvFile, type CsvCell, type CsvNumber } from "./files/csv.js";

// Infrastructure
export { Clock, SystemClock } from "./clock/clock.js";
export { clockProviders } from "./clock/clock.providers.js";
export {
  BaseDateEntity,
  DateType,
  DbDateColumn,
  dayStartIn,
  fromDbDate,
  monthDays,
  toDbDate,
} from "./clock/days.js";
export {
  createAppLog,
  type AppLog,
  type AppLogOptions,
  type LogLevel,
} from "./logger/appLog.js";
export { Logger } from "./logger/logger.js";
export { RealUUIDGeneratorService } from "./uuid/realUUIDGenerator.service.js";
export { UUID } from "./uuid/uuid.js";
