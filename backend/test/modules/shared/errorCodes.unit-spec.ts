import { FPF, unknownException } from "@elvis8899/kit-server";
import { errorAnswer } from "@elvis8899/kit-server/testing";
import {
  DomainError,
  DomainErrorKindEnum,
} from "@shared/utils/domain/shared.errors";
import { ErrorCodeCase, itAnswersWithErrorCodes } from "@test/util/errorCodes";
import { HttpStatus } from "@test/util/httpStatus";

// Each kind's status, which every module's error is answered with
// (domainErrors.unit-spec.ts checks each against its kind)
const kinds: [DomainErrorKindEnum, number, string][] = [
  [DomainErrorKindEnum.NotFound, HttpStatus.NOT_FOUND, "Not Found"],
  [DomainErrorKindEnum.Conflict, HttpStatus.CONFLICT, "Conflict"],
  [
    DomainErrorKindEnum.Invalid,
    HttpStatus.UNPROCESSABLE_ENTITY,
    "Unprocessable Entity",
  ],
  [DomainErrorKindEnum.Unauthorized, HttpStatus.UNAUTHORIZED, "Unauthorized"],
  [DomainErrorKindEnum.Forbidden, HttpStatus.FORBIDDEN, "Forbidden"],
];

describe("[Unit] Shared error codes", () => {
  itAnswersWithErrorCodes([
    [
      "unknownException",
      () => unknownException(new Error("connection lost")),
      HttpStatus.INTERNAL_SERVER_ERROR,
      "Internal Server Error",
      "unknown",
    ],
    ...kinds.map(([kind, status, error]): ErrorCodeCase => [
      `a ${kind} error`,
      () =>
        new DomainError(kind, "user.notFound", {
          "pt-BR": "Sem permissão.",
          "en-US": "Not allowed.",
        }),
      status,
      error,
      "user.notFound",
    ]),
  ]);
});

describe("[Unit] unknownException", () => {
  it("Should keep the original error as the cause, out of the body", () => {
    const databaseError = new Error(
      'duplicate key value violates unique constraint "User_email_key"',
    );

    const exception = unknownException(databaseError);

    expect(exception.cause).toBe(databaseError);
    expect(JSON.stringify(errorAnswer(exception).body)).not.toContain(
      "User_email_key",
    );
  });
});

describe("[Unit] A domain error's body", () => {
  it("Should send an error's details in the body, and no details key without them", () => {
    const withDetails = new DomainError(
      DomainErrorKindEnum.Conflict,
      "user.cpfTaken",
      { "pt-BR": "Com detalhes.", "en-US": "With details." },
      { details: FPF.unsafeCoerce<object, never>({ available: 2 }) },
    );

    expect(errorAnswer(withDetails).body).toMatchObject({
      code: "user.cpfTaken",
      details: { available: 2 },
    });
    expect(
      errorAnswer(unknownException(new Error("x"))).body,
    ).not.toHaveProperty("details");
  });
});
