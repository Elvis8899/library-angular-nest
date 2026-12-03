import type { Page } from "@library/contracts";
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

/** A page of a list, as the API answers it. */
export type { Page } from "@library/contracts";

export type PaginatedEndpoint<T, Q> = (
  pageable: PageRequest<T, Q>,
) => Observable<Page<T>>;
