import { errorAnswer } from "@elvis8899/kit-server/testing";
import { DomainError } from "@shared/utils/domain/shared.errors";

// The frontend translates errors by code (errors.<code> in its pt-BR.ts), and
// its translationKeys.spec.ts checks every code has a translation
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
