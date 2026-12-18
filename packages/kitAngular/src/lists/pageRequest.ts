import type { Page } from "@elvis8899/kit-routes";
import { Observable } from "rxjs";

export interface PaginatedSort<T> {
  property: keyof T;
  order: "asc" | "desc";
}

export interface PageRequest<T, Q> {
  limit: number;
  page: number;
  sort?: PaginatedSort<T>;
  query?: Q;
}

/** What a list asks its pages of, as a PaginatedDataSource calls it. */
export type PaginatedEndpoint<T, Q> = (
  pageable: PageRequest<T, Q>,
) => Observable<Page<T>>;

/**
 * A page request's page and size, as a list route's query string takes
 * them: page 0 and missing values left out, so the API uses its defaults.
 * The filters and the order are left to each list, which knows what its
 * route reads.
 */
export const pageQuery = <T, Q>(
  req?: PageRequest<T, Q>,
): { page?: number; limit?: number } => ({
  page: req?.page === 0 ? undefined : req?.page,
  limit: req?.limit === 0 ? undefined : req?.limit,
});
