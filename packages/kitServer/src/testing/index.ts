// @elvis8899/kit-server/testing: what an app's specs use to check the
// kit's promises, which its sources never import. No test runner of its
// own: each function answers the problems it finds (none when the app
// holds), and the app's specs and setup files expect them empty.

// The checks of every use case's run
export {
  presentLiteral,
  routeErrorCheck,
  routeUseCases,
  type Literal,
  type RouteUseCase,
  type StandInOptions,
} from "./routeErrors.js";
export {
  RunChecks,
  changeCheck,
  runChecks,
  type RunCheck,
} from "./runChecks.js";

// The app as a whole: its routes, use cases, errors and modules
export {
  undocumentedRoutes,
  unprovidedUseCases,
  unservedRoutes,
  type RouteTables,
} from "./apiConformance.js";
export { domainErrorProblems } from "./domainErrors.js";
export {
  editGuardCases,
  savedAsReadProblems,
  type EditGuardCase,
  type GuardedEdit,
  type RevisedRow,
} from "./editGuard.js";
export { requestsTo, useCaseRuns, type ReadableMetrics } from "./metrics.js";
export { moduleBoundaries } from "./moduleBoundaries.js";
export { moduleExports, type ModuleExports } from "./moduleExports.js";
export {
  moduleSeamProblems,
  type AllowedCrossings,
  type ModuleSeamOptions,
} from "./moduleSeams.js";
export {
  uniqueIndexProblems,
  type UniqueIndexOptions,
} from "./uniqueIndexes.js";

// Harnesses
export {
  e2eClient,
  type CallOptions,
  type E2eAgent,
  type E2eAnswer,
  type E2eApi,
  type E2eCall,
  type E2eClient,
  type E2eClientOptions,
  type E2eRefusal,
  type E2eRequest,
  type FileAnswer,
  type Refusal,
  type UploadFile,
} from "./e2eClient.js";
export {
  handlerContainer,
  typedGet,
  type TypedGet,
} from "./handlerContainer.js";
// The sessions' store in memory, now kit-server/sessions'; kept here too
export { MemoryRefreshSessions } from "../sessions/memoryRefreshSessions.js";
export {
  fakeProviders,
  findPortBindings,
  realProviders,
} from "./portBindings.js";
export { resetDatabase, type RawRunner } from "./resetDatabase.js";
export { boundRoute, checkedRequest, passes } from "./routeChecks.js";
export { workerDatabaseUrl } from "./workerDatabase.js";

// The kit's internals a spec reads, out of the package's main entry: the
// modules' subscriptions, the error answers' statuses and bodies, a
// route's served path
export { subscribeAll } from "../events/subscriptions.js";
export {
  domainErrorStatuses,
  errorAnswer,
  type ErrorAnswer,
} from "../http/errorAnswers.js";
export { servedPath } from "../http/registerRoutes.js";
