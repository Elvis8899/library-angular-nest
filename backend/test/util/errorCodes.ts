import { errorAnswer } from "@elvis8899/kit-server/testing";
import { DomainError } from "@shared/utils/domain/shared.errors";

// An error's body carries its code and its text in each language, which the
// frontend shows in the screen's (domainErrors.unit-spec.ts checks each
// error has them all)
export type ErrorCodeCase = [
  name: string,
  createError: () => DomainError,
  statusCode: number,
  error: string,
  code: string,
];

/** Checks the status, body and code each module error is answered with. */
export const itAnswersWithErrorCodes = (cases: ErrorCodeCase[]): void => {
  it.each(cases)(
    "%s answers %i %s with the code %s",
    (_name, createError, statusCode, error, code) => {
      const domainError = createError();
      const answer = errorAnswer(domainError);

      expect(answer.status).toBe(statusCode);
      // The message stays readable for other clients
      expect(answer.body).toMatchObject({
        statusCode,
        error,
        code,
        message: domainError.message,
      });
      expect(domainError.message).not.toBe(code);
    },
  );
};
