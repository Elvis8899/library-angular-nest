// The codes the API's errors carry, the details some send and the languages
// every error's text is written in, without Zod. The backend's errors take
// only these codes and hold their texts (domainError); the frontend shows
// an error's text in the screen's language and reads the details typed

import type {
  ApiErrorBody as KitApiErrorBody,
  ErrorDetails as KitErrorDetails,
  Locale,
} from "@elvis8899/kit-routes";

/** Every code an API error answers with. */
export const errorCodes = [
  // Any error the API didn't expect
  "unknown",
  // auth
  "auth.wrongCredentials",
  "auth.sessionExpired",
  // An access token from before its user's access changed: the frontend
  // refreshes it and tries again (any route's 401)
  "auth.accessChanged",
  "auth.accountDeactivated",
  "auth.wrongCurrentPassword",
  "auth.samePassword",
  // book (Lending example)
  "book.notFound",
  "book.noAvailableCopy",
  "book.copyNotFound",
  "book.coverNotFound",
  "book.coverType",
  "book.coverTooLarge",
  "book.coverChanged",
  // rental (Lending example)
  "rental.notFound",
  "rental.finished",
  "rental.unavailable",
  // user
  "user.notFound",
  "user.cpfTaken",
  "user.emailTaken",
  "user.deactivateSelf",
  // Lending example
  "user.hasActiveRentals",
] as const;
export type ErrorCode = (typeof errorCodes)[number];

// The details some codes send are @elvis8899/kit-routes's ErrorDetailsOf,
// which this file would extend by declaration merging:
//
//   declare module "@elvis8899/kit-routes" {
//     interface ErrorDetailsOf {
//       "user.emailTaken": { userId: string };
//     }
//   }
//
// which makes that error take them and the frontend's `detailsOf` read them
// typed. None does yet.

declare module "@elvis8899/kit-routes" {
  /** The languages the screens show, which every error's text is written
   * in. */
  interface ErrorLocales {
    "pt-BR": true;
    "en-US": true;
  }
}

/** The languages the screens show, Portuguese first: an error's `message` is
 * its pt-BR text. */
export const locales = ["pt-BR", "en-US"] as const satisfies readonly Locale[];

/** What an error of the code sends as `details`: undefined for most. */
export type ErrorDetails<C extends ErrorCode> = KitErrorDetails<C>;

/** An error's body: its status and reason, message, code and details. */
export type ApiErrorBody<C extends ErrorCode = ErrorCode> = KitApiErrorBody<C>;
