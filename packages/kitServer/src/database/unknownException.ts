import { FPF } from "../application/monads.js";
import {
  DomainError,
  DomainErrorKindEnum,
  type ErrorText,
} from "../domain/domain.errors.js";

/**
 * What the API didn't expect (a database's error, as the storage helpers
 * wrap it): a 500 with the code `unknown`. The original error is kept as
 * the cause, which the logs show; sent as the body, it would show clients
 * the database's messages and constraint names. Its text is in Portuguese
 * and English, the kit's languages.
 */
export class UnknownException extends DomainError {
  constructor(cause: unknown) {
    super(
      DomainErrorKindEnum.Unknown,
      "unknown",
      // An app's languages are its own (kit-routes' ErrorLocales): the kit
      // writes the two its apps name
      FPF.unsafeCoerce<Readonly<Record<string, string>>, ErrorText>({
        "pt-BR": "Algo deu errado. Tente novamente.",
        "en-US": "Something went wrong. Please try again.",
      }),
      { cause },
    );
  }
}

export const unknownException = (error: unknown): UnknownException =>
  new UnknownException(error);
