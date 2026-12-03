import type { AnyRoute, RouteError } from "@elvis8899/kit-routes";
import { kindOfCode } from "../domain/domain.errors.js";
import { domainErrorStatuses } from "./errorAnswers.js";

// The domain errors a route answers (its contract's `errors`), by the
// status each kind answers with

/** A route's error, its code and its note. */
export const errorEntry = (error: RouteError): readonly [string, string?] =>
  typeof error === "string" ? [error] : error;

/** The HTTP status of a code a route lists: its kind's (`errorAnswer`).
 * A code no loaded class declares stops the API from starting, so a
 * renamed or removed error can't stay in a route. */
const statusOfCode = (route: string, code: string): number => {
  const kind = kindOfCode(code);
  if (kind === undefined)
    throw new Error(`${route} lists ${code}, which no domain error declares`);
  return domainErrorStatuses[kind];
};

/** The codes a route answers with one status, and each as Swagger
 * describes it (with its note). */
export interface StatusErrors {
  codes: string[];
  described: string[];
}

/**
 * A route's errors by status: a pair adds a note on when the error
 * happens, `errors: ["purchase.lineNotFound", ["purchase.lineStatus", "já
 * comprado"]]` giving 404 "purchase.lineNotFound" and 409
 * "purchase.lineStatus (já comprado)".
 */
export const errorsByStatus = ({
  method,
  path,
  spec,
}: AnyRoute): ReadonlyMap<number, StatusErrors> => {
  const byStatus = new Map<number, StatusErrors>();
  for (const error of spec.errors ?? []) {
    const [code, note] = errorEntry(error);
    const status = statusOfCode(`${method} ${path}`, code);
    const { codes, described } = byStatus.get(status) ?? {
      codes: [],
      described: [],
    };
    byStatus.set(status, {
      codes: [...codes, code],
      described: [...described, note ? `${code} (${note})` : code],
    });
  }
  return byStatus;
};

/** The codes a route documents. */
export const documentedCodes = (route: AnyRoute): ReadonlySet<string> =>
  new Set((route.spec.errors ?? []).map((error) => errorEntry(error)[0]));
