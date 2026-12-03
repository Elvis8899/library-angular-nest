import type { Page } from "@library/contracts";

/** A page of a list, as the API answers it. */
export type PaginatedResponse<Data> = Page<Data>;
