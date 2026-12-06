import {
  DomainErrorKindEnum,
  domainError,
} from "@shared/utils/domain/shared.errors";

export class UserCPFAlreadyExistsException extends domainError(
  DomainErrorKindEnum.Conflict,
  "user.cpfTaken",
  {
    "pt-BR": "O CPF informado já está sendo usado por outro usuário.",
    "en-US": "This CPF is already used by another user.",
  },
) {}

export class UserNotFoundException extends domainError(
  DomainErrorKindEnum.NotFound,
  "user.notFound",
  {
    "pt-BR": "Usuário não encontrado.",
    "en-US": "User not found.",
  },
) {}

export const userCPFAlreadyExistsException = () =>
  new UserCPFAlreadyExistsException();

export const userNotFoundException = () => new UserNotFoundException();

export class UserEmailAlreadyExistsException extends domainError(
  DomainErrorKindEnum.Conflict,
  "user.emailTaken",
  {
    "pt-BR": "O email informado já está sendo usado por outro usuário.",
    "en-US": "This email is already used by another user.",
  },
) {}

export const userEmailAlreadyExistsException = () =>
  new UserEmailAlreadyExistsException();

export class UserDeactivatesSelfException extends domainError(
  DomainErrorKindEnum.Conflict,
  "user.deactivateSelf",
  {
    "pt-BR": "Você não pode desativar a sua própria conta.",
    "en-US": "You can't deactivate your own account.",
  },
) {}

export const userDeactivatesSelfException = () =>
  new UserDeactivatesSelfException();

// Lending example: used by RealUserRepository.deleteById
export class UserHasActiveRentalsException extends domainError(
  DomainErrorKindEnum.Conflict,
  "user.hasActiveRentals",
  {
    "pt-BR":
      "O usuário tem empréstimos em andamento. Finalize-os antes de excluí-lo.",
    "en-US":
      "This user has rentals in progress. Finish them before deleting the user.",
  },
) {}

export const userHasActiveRentalsException = () =>
  new UserHasActiveRentalsException();
