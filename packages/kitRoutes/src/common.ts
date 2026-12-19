import { z } from "zod";

/**
 * A moment: an ISO string on the wire, a `Date` on the server. A contract's
 * exported type is the wire's (`z.input`, what a client receives); the
 * server's handlers return `z.output` of it (`Sent`).
 */
export const Timestamp = z.codec(z.iso.datetime(), z.date(), {
  decode: (text) => new Date(text),
  encode: (date) => date.toISOString(),
});

/** What the server sends for a contract, before JSON writes its dates. */
export type Sent<Schema extends z.ZodType> = z.output<Schema>;

const maxPageValue = 1000;

// Missing, out-of-range or malformed values fall back instead of failing
const pageNumber = (number: z.ZodCoercedNumber, fallback: number) =>
  number.max(maxPageValue).catch(fallback).default(fallback);

/** Which page of a list, from the query string: pages count from 0, and a
 * page holds at least one item (20 when the client doesn't say). */
export const PageQuery = z.object({
  page: pageNumber(z.coerce.number().int().nonnegative(), 0).describe(
    "Página, a partir de 0",
  ),
  limit: pageNumber(z.coerce.number().int().positive(), 20).describe(
    "Itens por página",
  ),
});
// What a client sends (z.coerce reads anything, so the input type is unknown)
export type PageQuery = { page?: number; limit?: number };

/** A page of a list: its items, the page's number from 0, its size and the
 * whole list's count. */
export const page = <Item extends z.ZodType>(item: Item) =>
  z.object({
    data: z.array(item),
    count: z.number().int().describe("Itens na lista inteira"),
    limit: z.number().int().describe("Itens por página"),
    page: z.number().int().describe("Página, a partir de 0"),
  });
/** A page of `Item`s as the wire carries it, for code over any list's
 * pages (a list's own contract is `contract(page(X), …)`). */
export type Page<Item> = Omit<z.input<ReturnType<typeof page>>, "data"> & {
  data: Item[];
};

/** A query-string filter: left blank, it's none. */
export const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    schema.optional(),
  );

/**
 * In a record's answer, what its edit form opened it with: kit-server's
 * `editGuard` makes it, and the form sends it back as it came (`editQuery`).
 * `description` is what the OpenAPI document says of it.
 */
export const editFingerprint = (description: string) =>
  z.string().max(32).describe(description);

/**
 * An edit route's query string: the record's fingerprint as its form opened
 * it, so a save over someone else's change is refused. The description is the
 * app's, as the error it's refused with. The save may leave it out where the
 * app accepts that with `.partial()` (tabs from before it had fingerprints,
 * a route that also adds the record).
 */
export const editQuery = (description: string) =>
  z.object({ editFingerprint: editFingerprint(description) });

/** A query string's contract, for code that takes any of them. */
export type QueryContract = z.ZodObject;

/** A query string as a route receives it, before its contract reads it:
 * each parameter text, optional where the contract allows leaving it out.
 * A route's call carries it (`RouteCall`), and the server reads it with a
 * schema built from the contract, so the fields are declared once. */
export type QueryString<Schema extends z.ZodObject> = Flat<
  {
    [
      Key in Exclude<keyof z.input<Schema>, OptionalKeys<z.input<Schema>>>
    ]: string;
  } & {
    [Key in OptionalKeys<z.input<Schema>>]?: string;
  }
>;

/** What a client puts in a query string, the other side of QueryString:
 * each parameter as its contract reads it (a boolean, a number, an enum's
 * member), optional where the contract allows leaving it out. */
export type QueryParams<Schema extends z.ZodObject> = Flat<
  {
    [
      Key in Exclude<keyof z.input<Schema>, OptionalKeys<z.input<Schema>>>
    ]: ParsedParam<Schema, Key>;
  } & {
    [Key in OptionalKeys<z.input<Schema>>]?: ParsedParam<Schema, Key>;
  }
>;

// The keys a query string may leave out
type OptionalKeys<T> = {
  [Key in keyof T]-?: undefined extends T[Key] ? Key : never;
}[keyof T];

// A parameter as its contract reads it
type ParsedParam<
  Schema extends z.ZodObject,
  Key,
> = Key extends keyof z.output<Schema> ? z.output<Schema>[Key] : never;

// One object type instead of an intersection, as editors show it
type Flat<T> = { [Key in keyof T]: T[Key] };
