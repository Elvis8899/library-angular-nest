import { describe, expect, it } from "vitest";
import * as testing from "./index.js";
import { resetDatabase } from "./index.js";

describe("The package's testing entry", () => {
  it("Should export the specs' checks and harnesses", () => {
    expect(Object.keys(testing).sort()).toEqual(
      [
        "MemoryRefreshSessions",
        "RunChecks",
        "boundRoute",
        "changeCheck",
        "checkedRequest",
        "domainErrorProblems",
        "domainErrorStatuses",
        "e2eClient",
        "editGuardCases",
        "errorAnswer",
        "fakeProviders",
        "findPortBindings",
        "handlerContainer",
        "moduleBoundaries",
        "moduleExports",
        "moduleSeamProblems",
        "passes",
        "presentLiteral",
        "realProviders",
        "requestsTo",
        "resetDatabase",
        "routeErrorCheck",
        "routeUseCases",
        "runChecks",
        "savedAsReadProblems",
        "servedPath",
        "subscribeAll",
        "typedGet",
        "undocumentedRoutes",
        "uniqueIndexProblems",
        "unprovidedUseCases",
        "unservedRoutes",
        "useCaseRuns",
        "workerDatabaseUrl",
      ].sort(),
    );
  });
});

describe("resetDatabase", () => {
  it("Should empty every model's table in one statement", async () => {
    const executed: string[] = [];
    const client = {
      $executeRawUnsafe: (sql: string) => Promise.resolve(executed.push(sql)),
    };

    await resetDatabase(client, ["User", "Book"]);
    await resetDatabase(client, []);

    expect(executed).toEqual(['TRUNCATE TABLE "User", "Book" CASCADE']);
  });
});
