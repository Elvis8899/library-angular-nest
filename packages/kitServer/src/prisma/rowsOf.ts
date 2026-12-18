import type { z } from "zod";
import { FPF, TE } from "../application/monads.js";
import { validateFromUnknown } from "../application/validateWith.js";
import { validateRows } from "../database/rows.js";
import { unknownException } from "../database/unknownException.js";

/**
 * A query's rows checked by their schema, for one that isn't a model's
 * (`$queryRaw`, a `groupBy`):
 *
 *   rowsOf(MonthTotal, "MonthTotal")(() => this.prisma.$queryRaw`…`)
 */
export const rowsOf =
  <Schema extends z.ZodType>(schema: Schema, name: string) =>
  (
    query: () => Promise<readonly unknown[]>,
  ): TE.TaskEither<Error, z.output<Schema>[]> =>
    FPF.pipe(
      TE.tryCatch(query, unknownException),
      TE.chainEitherK(validateRows(validateFromUnknown(schema, name))),
    );
