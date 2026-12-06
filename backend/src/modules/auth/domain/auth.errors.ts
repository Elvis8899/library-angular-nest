import {
  DomainErrorKindEnum,
  domainError,
} from "@shared/utils/domain/shared.errors";

export class WrongAuthException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.wrongCredentials",
  {
    "pt-BR": "O email e/ou senha estão incorretos.",
    "en-US": "The email or password is incorrect.",
  },
) {}

export const wrongAuthException = () => new WrongAuthException();

export class InvalidRefreshTokenException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.sessionExpired",
  {
    "pt-BR": "Sessão expirada. Faça login novamente.",
    "en-US": "Your session expired. Please log in again.",
  },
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
  {
    "pt-BR": "Seu acesso mudou. Se a sessão terminou, entre novamente.",
    "en-US": "Your access changed. If your session ended, log in again.",
  },
) {}

export const accessChangedException = () => new AccessChangedException();

export class AccountDeactivatedException extends domainError(
  DomainErrorKindEnum.Unauthorized,
  "auth.accountDeactivated",
  {
    "pt-BR": "Esta conta está desativada. Fale com um administrador.",
    "en-US": "This account is deactivated. Ask an administrator.",
  },
) {}

export const accountDeactivatedException = () =>
  new AccountDeactivatedException();

// A change of one's own password: the current one, which proves it's the
// user, didn't match. Invalid, not Unauthorized: the session is fine, and a
// 401 would have the frontend refresh and try again
export class WrongCurrentPasswordException extends domainError(
  DomainErrorKindEnum.Invalid,
  "auth.wrongCurrentPassword",
  {
    "pt-BR": "A senha atual está incorreta.",
    "en-US": "The current password is incorrect.",
  },
) {}

export const wrongCurrentPasswordException = () =>
  new WrongCurrentPasswordException();

export class SamePasswordException extends domainError(
  DomainErrorKindEnum.Invalid,
  "auth.samePassword",
  {
    "pt-BR": "A nova senha deve ser diferente da atual.",
    "en-US": "The new password must differ from the current one.",
  },
) {}

export const samePasswordException = () => new SamePasswordException();
