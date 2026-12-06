import { z } from "zod";
import { unprocessable } from "../http/httpError.js";
import { E, FPF, ID } from "./monads.js";

/** Parses with a Zod schema into an `Either`: the parsed value, or a 422
 * (`unprocessable`) naming what was invalid (`dataKind`) and why. */
export function validateWith<Validator extends z.ZodType>(
  validator: Validator,
  dataKind: string,
): (input: z.input<Validator>) => E.Either<Error, z.output<Validator>> {
  return FPF.flow(
    (input: z.input<Validator>) => validator.safeParse(input),
    ID.map(({ success, data, error }) =>
      success ? E.right(data) : E.left(error),
    ),
    E.mapLeft((error) =>
      unprocessable(
        `The data ${dataKind} is invalid - ${error}`,
        `invalid-${dataKind}`,
      ),
    ),
  );
}

/** `validateWith` for a value of no known type (a row read from the
 * database). */
export const validateFromUnknown = <Validator extends z.ZodType>(
  validator: Validator,
  dataKind: string,
) => FPF.flow(FPF.unsafeCoerce, validateWith<Validator>(validator, dataKind));
