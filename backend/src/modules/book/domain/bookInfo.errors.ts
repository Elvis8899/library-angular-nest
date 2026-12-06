import {
  DomainErrorKindEnum,
  domainError,
} from "@shared/utils/domain/shared.errors";

export class BookInfoNotFoundException extends domainError(
  DomainErrorKindEnum.NotFound,
  "book.notFound",
  {
    "pt-BR": "Livro não encontrado.",
    "en-US": "Book not found.",
  },
) {}

export const bookInfoNotFoundException = () => new BookInfoNotFoundException();

export class BookItemNotFoundException extends domainError(
  DomainErrorKindEnum.NotFound,
  "book.copyNotFound",
  {
    "pt-BR": "Exemplar não encontrado.",
    "en-US": "Copy not found.",
  },
) {}

export const bookItemNotFoundException = () => new BookItemNotFoundException();

export class AvailableBookItemNotFoundException extends domainError(
  DomainErrorKindEnum.NotFound,
  "book.noAvailableCopy",
  {
    "pt-BR": "Nenhum exemplar livre deste livro.",
    "en-US": "No copy of this book is available.",
  },
) {}

export const availableBookItemNotFoundException = () =>
  new AvailableBookItemNotFoundException();

export class BookCoverNotFoundException extends domainError(
  DomainErrorKindEnum.NotFound,
  "book.coverNotFound",
  {
    "pt-BR": "Livro sem capa.",
    "en-US": "The book has no cover.",
  },
) {}

export const bookCoverNotFoundException = () =>
  new BookCoverNotFoundException();

export class BookCoverTypeException extends domainError(
  DomainErrorKindEnum.Invalid,
  "book.coverType",
  {
    "pt-BR": "A capa deve ser uma imagem JPG, PNG, WEBP ou GIF.",
    "en-US": "The cover must be a JPG, PNG, WEBP or GIF image.",
  },
) {}

export const bookCoverTypeException = () => new BookCoverTypeException();

export class BookCoverTooLargeException extends domainError(
  DomainErrorKindEnum.Invalid,
  "book.coverTooLarge",
  {
    "pt-BR": "A capa deve ter até 5 MB.",
    "en-US": "The cover must be up to 5 MB.",
  },
) {}

export const bookCoverTooLargeException = () =>
  new BookCoverTooLargeException();

export class BookCoverChangedException extends domainError(
  DomainErrorKindEnum.Conflict,
  "book.coverChanged",
  {
    "pt-BR":
      "A capa do livro mudou enquanto esta era enviada; recarregue e tente de novo.",
    "en-US":
      "The book's cover changed while this one was sent; reload and try again.",
  },
) {}

export const bookCoverChangedException = () => new BookCoverChangedException();
