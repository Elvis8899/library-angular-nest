import { describe, expectTypeOf, it } from "vitest";
import type {
  AnyErrorDetails,
  ApiErrorBody,
  ErrorCode,
  ErrorDetails,
  ErrorMessages,
  Locale,
} from "./errors.js";

// What an app adds, as it would to "@elvis8899/kit-routes"
declare module "./errors.js" {
  interface ErrorDetailsOf {
    "book.taken": { bookId: string };
    "book.similar": { titles: string[] } | undefined;
  }
  interface ErrorLocales {
    "pt-BR": true;
    "en-US": true;
  }
}

describe("ErrorDetails", () => {
  it("Should be a code's own details, none for most codes, and any for a code not known", () => {
    expectTypeOf<ErrorDetails<"book.taken">>().toEqualTypeOf<{
      bookId: string;
    }>();
    expectTypeOf<ErrorDetails<"book.notFound">>().toEqualTypeOf<undefined>();
    expectTypeOf<AnyErrorDetails>().toEqualTypeOf<
      { bookId: string } | { titles: string[] } | undefined
    >();
    expectTypeOf<ErrorDetails<ErrorCode>>().toEqualTypeOf<
      AnyErrorDetails | undefined
    >();
  });
});

describe("ApiErrorBody", () => {
  it("Should carry the code, its details and its text in each of the app's languages", () => {
    expectTypeOf<Locale>().toEqualTypeOf<"pt-BR" | "en-US">();
    expectTypeOf<ApiErrorBody<"book.taken">>().toEqualTypeOf<{
      statusCode: number;
      error: string;
      message: string;
      code: "book.taken";
      changedMeanwhile?: true;
      details?: { bookId: string };
      messages: ErrorMessages;
    }>();
    expectTypeOf<ErrorMessages>().toEqualTypeOf<
      Readonly<{ "pt-BR": string; "en-US": string }>
    >();
  });
});
