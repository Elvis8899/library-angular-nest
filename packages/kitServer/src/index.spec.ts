import { describe, expect, it } from "vitest";
import * as kit from "./index.js";

describe("The package's entry", () => {
  it("Should export the server's pieces", () => {
    expect(Object.keys(kit)).toEqual(
      expect.arrayContaining([
        "Container",
        "injectable",
        "defineModule",
        "Command",
        "Query",
        "bind",
        "bindRoutes",
        "serveApi",
        "domainError",
        "onDomainEvent",
        "afterCommand",
        "Logger",
        "Clock",
        "useCaseRuntime",
        "attemptLimit",
        "portBindings",
        "FakeRows",
        "uniqueKeys",
        "unknownException",
      ]),
    );
  });

  it("Should keep the kit's internals out of it", () => {
    const internals = [
      "registerRoutes",
      "openApiDocument",
      "operationOf",
      "errorsByStatus",
      "errorBodySchema",
      "inlineDisposition",
      "kindOfCode",
      "commandDoneKey",
      "dayIn",
      "loggerOnRightR",
      "summaryOf",
      "answerError",
      "logRequests",
      "contractRef",
      // Preparing use cases is every container's own
      "preparation",
      "useCaseRunContext",
      "useCaseProviders",
      "uuidProviders",
      // The specs', in /testing
      "runNameOf",
      "useCasesOf",
      "documentedCodes",
      "isUseCase",
      "subscribeAll",
      "tokenOf",
      "dependenciesOf",
      "errorAnswer",
      "domainErrorStatuses",
      "servedPath",
      "runChecks",
      "moduleBoundaries",
      // Prisma's, in /prisma
      "prismaTasks",
      "rowReads",
      "transactionTask",
      "mapUniqueViolations",
      "resetDatabase",
      // A login's, in /sessions
      "JwtService",
      "Sessions",
      "sessionProviders",
    ];
    expect(Object.keys(kit).filter((name) => internals.includes(name))).toEqual(
      [],
    );
  });
});
