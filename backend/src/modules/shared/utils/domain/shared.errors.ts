import {
  DomainErrorKindEnum,
  ErrorText,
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
 *     DomainErrorKindEnum.Conflict, "user.emailTaken",
 *     { "pt-BR": "O email…", "en-US": "This email…" },
 *   ) {}
 *
 * its text in each of the contracts' `locales`, built with
 * `new UserEmailAlreadyExistsException()`, or with `{ details }`.
 * Its code is one of the contracts' errorCodes; a route lists it in its
 * `errors`.
 */
export const domainError = <C extends ErrorCode>(
  kind: DomainErrorKindEnum,
  code: C,
  text: ErrorText,
) => kitDomainError(kind, code, text);
