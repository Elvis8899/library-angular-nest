import type {
  AnyErrorDetails,
  ErrorCode,
  ErrorDetails,
  ErrorMessages,
  Locale,
} from "@elvis8899/kit-routes";

/**
 * What went wrong, in domain terms. The API answers each kind with its
 * HTTP status (`domainErrorStatuses`), so the domain never picks one.
 */
export enum DomainErrorKindEnum {
  NotFound = "notFound",
  Conflict = "conflict",
  // Input that breaks a business rule (a future date), beyond its shape
  Invalid = "invalid",
  Unauthorized = "unauthorized",
  // An action the user's rights don't allow. It carries a code, which tells
  // a client not to log out as it does on a check's 403
  Forbidden = "forbidden",
  Unknown = "unknown",
}

/**
 * An error's text: one string or, where the app names its languages
 * (kit-routes' `ErrorLocales`), its text in each, the first one written
 * being its `message` (the logs', and other clients').
 */
export type ErrorText = [Locale] extends [never] ? string : ErrorMessages;

// What an error's text is at runtime, whichever the app's languages
type AnyErrorText = string | Readonly<Record<string, string>>;

export type DomainErrorOptions<C extends ErrorCode = ErrorCode> =
  ErrorOptions & {
    /** What the client needs to act on the error, sent in the body: the
     * contracts' ErrorDetails of the code. */
    details?: ErrorDetails<C>;
  };

// The text an error's `message` is: the first language's, or the one text
const messageOf = (text: AnyErrorText): string =>
  typeof text === "string" ? text : (Object.values(text)[0] ?? "");

/**
 * A domain error: a kind, a `code` (`<module>.<what>`, `user.emailTaken`),
 * its text (`message`; `messages` has it in each language where the app
 * names its languages, and a client shows its own) and the code's details.
 */
export class DomainError extends Error {
  readonly details?: AnyErrorDetails;
  // A conflict because someone else saved first (changedMeanwhileError): a
  // client reloads before trying again
  readonly changedMeanwhile: boolean = false;
  /** Its text in each language; none where the app names no languages. */
  readonly messages?: Readonly<Record<string, string>>;

  constructor(
    readonly kind: DomainErrorKindEnum,
    readonly code: ErrorCode,
    text: ErrorText,
    options?: DomainErrorOptions,
  ) {
    const anyText: AnyErrorText = text;
    super(messageOf(anyText), options);
    this.name = new.target.name;
    this.details = options?.details;
    if (typeof anyText !== "string") this.messages = anyText;
  }
}

// Each code's kind, as its class declares it: the routes name their errors
// by code (the contracts' `errors`), and the OpenAPI document documents
// each under its kind's status
const kindsByCode = new Map<string, DomainErrorKindEnum>();

/** The kind of the domain error a code is, once its class is loaded. */
export const kindOfCode = (code: string): DomainErrorKindEnum | undefined =>
  kindsByCode.get(code);

/**
 * What `domainError` returns: a class of `DomainError`s (`E`), built with
 * the code's details, its kind and code on the class too. Declared, so the
 * published types keep the `DomainError` (and `Error`) base.
 */
export interface DomainErrorClass<
  C extends ErrorCode = ErrorCode,
  E extends DomainError = DomainError,
> {
  new (options?: DomainErrorOptions<C>): E;
  readonly kind: DomainErrorKindEnum;
  readonly code: C;
}

/** A conflict that changed meanwhile, as `changedMeanwhileError` builds. */
export interface ChangedMeanwhileDomainError extends DomainError {
  readonly changedMeanwhile: true;
}

/**
 * The base of one domain error, so each module's error is one class:
 *
 *   export class UserEmailAlreadyExistsException extends domainError(
 *     DomainErrorKindEnum.Conflict, "user.emailTaken", "O email já é de outro usuário.",
 *   ) {}
 *
 * (`{ "pt-BR": "O email…", "en-US": "The email…" }` where the app names
 * its languages), built with `new UserEmailAlreadyExistsException()`, or
 * with `{ details }`.
 */
export const domainError = <C extends ErrorCode>(
  kind: DomainErrorKindEnum,
  code: C,
  text: ErrorText,
): DomainErrorClass<C> => {
  kindsByCode.set(code, kind);
  return class extends DomainError {
    // On the class too, for the specs that list every error
    static readonly kind = kind;
    static readonly code = code;

    constructor(options?: DomainErrorOptions<C>) {
      super(kind, code, text, options);
    }
  };
};

/**
 * A conflict because what the write read changed meanwhile (a conditional
 * write that matched nothing): another save got there first. The body says
 * so (`changedMeanwhile`), and a client reloads before trying again.
 *
 *   export class BookChangedException extends changedMeanwhileError(
 *     "book.changed", "Outra pessoa alterou o livro.",
 *   ) {}
 */
export const changedMeanwhileError = <C extends ErrorCode>(
  code: C,
  text: ErrorText,
): DomainErrorClass<C, ChangedMeanwhileDomainError> =>
  class extends domainError(DomainErrorKindEnum.Conflict, code, text) {
    override readonly changedMeanwhile = true;
  };
