import {
  DomainErrorKindEnum,
  domainError,
} from "@shared/utils/domain/shared.errors";

export class WrongAuthException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.wrongCredentials",
  "O email e/ou senha estão incorretos.",
) {}

export const wrongAuthException = () => new WrongAuthException();

export class InvalidRefreshTokenException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.sessionExpired",
  "Sessão expirada. Faça login novamente.",
) {}

export const invalidRefreshTokenException = () =>
  new InvalidRefreshTokenException();

// An access token from before a change of its user's access (or the end of
// its sessions): a 401 with a code, on which the frontend refreshes the
// token and repeats the request, so the user keeps working with the new
// access (or, sessions ended, the refresh fails and logs out)
export class AccessChangedException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.accessChanged",
  "Seu acesso mudou. Se a sessão terminou, entre novamente.",
) {}

export const accessChangedException = () => new AccessChangedException();

export class AccountDeactivatedException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.accountDeactivated",
  "Esta conta está desativada. Fale com um administrador.",
) {}

export const accountDeactivatedException = () =>
  new AccountDeactivatedException();
