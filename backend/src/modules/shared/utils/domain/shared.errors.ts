import {
  DomainError,
  DomainErrorKindEnum,
  domainError as kitDomainError,
} from "@elvis8899/kit-server";
import { ErrorCode } from "@library/contracts";

// The domain errors are @elvis8899/kit-server's, their codes the contracts'
// errorCodes: the API answers each kind with its HTTP status
// (domainErrorStatuses), so the domain never picks one
export {
  DomainError,
  DomainErrorKindEnum,
  type DomainErrorOptions,
} from "@elvis8899/kit-server";

/**
 * The base of one domain error, so each module's error is one class:
 *
 *   export class UserEmailAlreadyExistsException extends domainError(
 *     DomainErrorKindEnum.Conflict, "user.emailTaken", "O Email…",
 *   ) {}
 *
 * built with `new UserEmailAlreadyExistsException()`, or with `{ details }`.
 * Its code is one of the contracts' errorCodes; a route lists it in its
 * `errors`.
 */
export const domainError = <C extends ErrorCode>(
  kind: DomainErrorKindEnum,
  code: C,
  message: string,
) => kitDomainError(kind, code, message);

// The original error is kept as the cause, which the logs show. Sent as the
// body, it would show clients the database's messages and constraint names
export class UnknownException extends DomainError {
  constructor(cause: unknown) {
    super(DomainErrorKindEnum.Unknown, "unknown", "Erro interno do servidor.", {
      cause,
    });
  }
}

export const unknownException = (error: unknown): UnknownException =>
  new UnknownException(error);
