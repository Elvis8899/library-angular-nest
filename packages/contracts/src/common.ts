// The app's building blocks; the wire's (Timestamp, page, PageQuery,
// optionalParam, QueryString, Sent) and the named contracts' registry are
// @elvis8899/kit-routes's, which index.ts exports with these
import { contract } from "@elvis8899/kit-routes";
import { z } from "zod";

/** A record's id. */
export const Id = z.guid();

/** A business day, yyyy-MM-dd (dates.ts counts them). */
export const BusinessDate = z.iso.date();
export type BusinessDate = z.infer<typeof BusinessDate>;

/** A month, yyyy-MM. */
export const YearMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido (aaaa-mm)");
export type YearMonth = z.infer<typeof YearMonth>;

/** What a create answers: the new record's id. */
export const Created = contract(z.object({ id: Id }), { id: "Created" });
export type Created = z.input<typeof Created>;
