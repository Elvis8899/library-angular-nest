import { PageQuery } from "@elvis8899/kit-routes";
import type { PageWindow } from "./rows.js";

/** What a page's query asks for, before its defaults. */
export type PageRequest = PageQuery;

/** A list's page as its query use case takes it: the window of the rows it
 * holds, whose missing or malformed values fall back (`PageQuery`). */
export const PageRequestSchema = PageQuery.transform(
  ({ page, limit }): PageWindow => ({ page, limit, offset: page * limit }),
);

/** What a repository's paginated read takes: the window, and the filters
 * when there are any (`{ ...window, query }`). */
export type PaginatedQueryParams<Q = undefined> = [Q] extends [undefined]
  ? PageWindow
  : PageWindow & { query: Q };
