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
        "errorAnswer",
        "handlerContainer",
        "isUseCase",
        "moduleBoundaries",
        "moduleExports",
        "passes",
        "presentLiteral",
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
      ].sort(),
    );
  });
});
