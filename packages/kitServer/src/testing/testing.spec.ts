import { describe, expect, it } from "vitest";
import * as testing from "./index.js";

describe("The package's testing entry", () => {
  it("Should export the specs' checks and harnesses", () => {
    expect(Object.keys(testing).sort()).toEqual(
      [
        "MemoryRefreshSessions",
        "RunChecks",
        "boundRoute",
        "changeCheck",
        "checkedRequest",
        "dependenciesOf",
        "documentedCodes",
        "domainErrorProblems",
        "domainErrorStatuses",
        "e2eClient",
        "errorAnswer",
        "fakeProviders",
        "findPortBindings",
        "handlerContainer",
        "isUseCase",
        "moduleBoundaries",
        "moduleExports",
        "passes",
        "presentLiteral",
        "realProviders",
        "routeErrorCheck",
        "routeUseCases",
        "runChecks",
        "runNameOf",
        "servedPath",
        "subscribeAll",
        "tokenOf",
        "typedGet",
        "undocumentedRoutes",
        "unprovidedUseCases",
        "unservedRoutes",
        "useCasesOf",
        "workerDatabaseUrl",
      ].sort(),
    );
  });
});
