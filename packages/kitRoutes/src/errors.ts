// What an API's errors carry, without Zod: a code, its text, and for some
// codes their details, which clients read typed. The app names its codes'
// details and its languages by merging into the interfaces below:
//
//   declare module "@elvis8899/kit-routes" {
//     interface ErrorDetailsOf {
//       "user.emailTaken": { userId: string };
//     }
//     interface ErrorLocales {
//       "pt-BR": true;
//       "en-US": true;
//     }
//   }

/** A code an API error answers with: `<module>.<what>` (`user.emailTaken`),
 * or `unknown` for an error the API didn't expect. */
export type ErrorCode = `${string}.${string}` | "unknown";

/** What the codes that send details send, by code: empty here, the app
 * adds its codes by declaration merging. */
export interface ErrorDetailsOf {}

/** The languages an error's text is written in, as keys: empty here, the
 * app adds its own by declaration merging (`"pt-BR": true`). With none, an
 * error's body has no `messages`. */
export interface ErrorLocales {}

/** The details any error may send, whichever its code. */
export type AnyErrorDetails = ErrorDetailsOf[keyof ErrorDetailsOf];

/** What an error of the code sends as `details`: undefined for most, and
 * any code's details for a code not known (ErrorCode itself). */
export type ErrorDetails<C extends ErrorCode> = [ErrorCode] extends [C]
  ? AnyErrorDetails | undefined
  : C extends keyof ErrorDetailsOf
    ? ErrorDetailsOf[C]
    : undefined;

/** A language an error's text is written in (ErrorLocales). */
export type Locale = Extract<keyof ErrorLocales, string>;

/** An error's text in each language: a client shows its language's. */
export type ErrorMessages = Readonly<Record<Locale, string>>;

/**
 * An error's body: the HTTP status and its name, the code, the text
 * (`message`; `messages` has it in each language, where the app names its
 * languages) and the code's details. `changedMeanwhile` says another save
 * got there first: a client reloads before trying again.
 */
export type ApiErrorBody<C extends ErrorCode = ErrorCode> = Flat<
  {
    statusCode: number;
    error: string;
    message: string;
    code: C;
    changedMeanwhile?: true;
    details?: ErrorDetails<C>;
  } & ([Locale] extends [never] ? unknown : { messages: ErrorMessages })
>;

// One object type instead of an intersection, as editors show it
type Flat<T> = { [Key in keyof T]: T[Key] };
