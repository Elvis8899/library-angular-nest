import { FPF, injectable, perform, Query, RTE } from "@elvis8899/kit-server";
import { BookInfoQuery } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { BookInfo } from "@modules/book/domain/bookInfo.entity";
import { Paginated } from "@shared/utils/database/repository.port";
import { PageRequestSchema } from "@shared/utils/domain/query.base";
import { z } from "zod";

/** The list's filters as the repository reads them: the order as one sort. */
export const BookInfoListFilters = BookInfoQuery.transform(
  ({ sortBy, order, ...filters }) => ({
    ...filters,
    sort: { by: sortBy, order },
  }),
);

const Input = z.object({
  page: PageRequestSchema,
  filters: BookInfoListFilters,
});
type Input = z.output<typeof Input>;

export class PaginatedBookInfosQuery extends Query(Input)<Paginated<BookInfo>> {
  constructor(private readonly bookInfoRepository: BookInfoRepository) {
    super();
  }

  protected pipeline({ page, filters }: Input) {
    return FPF.pipe(
      RTE.right({ ...page, query: filters }),
      RTE.chain(perform(this.bookInfoRepository).findAllPaginated),
    );
  }
}
injectable(PaginatedBookInfosQuery, [BookInfoRepository]);
