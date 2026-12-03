import { PageRequest } from "@app/models/utils/pageRequest.entity";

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
