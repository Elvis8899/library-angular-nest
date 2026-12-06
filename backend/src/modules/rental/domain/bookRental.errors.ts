import {
  DomainErrorKindEnum,
  domainError,
} from "@shared/utils/domain/shared.errors";

export class BookRentalNotFoundException extends domainError(
  DomainErrorKindEnum.NotFound,
  "rental.notFound",
  {
    "pt-BR": "Empréstimo não encontrado.",
    "en-US": "Rental not found.",
  },
) {}

export const bookRentalNotFoundException = () =>
  new BookRentalNotFoundException();

export class BookRentalFinishedException extends domainError(
  DomainErrorKindEnum.Conflict,
  "rental.finished",
  {
    "pt-BR": "Este empréstimo já foi finalizado.",
    "en-US": "This rental has already ended.",
  },
) {}

export const bookRentalFinishedException = () =>
  new BookRentalFinishedException();

export class BookRentalNotAvailableException extends domainError(
  DomainErrorKindEnum.Conflict,
  "rental.unavailable",
  {
    "pt-BR": "Livro indisponível.",
    "en-US": "Book unavailable.",
  },
) {}

export const bookRentalNotAvailableException = () =>
  new BookRentalNotAvailableException();
