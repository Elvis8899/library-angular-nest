import {
  Clock,
  FPF,
  injectable,
  perform,
  Query,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { BookRental as BookRentalContract, Sent } from "@library/contracts";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import {
  rentalDetailsOf,
  RentalStatusEnum,
} from "@modules/rental/domain/bookRental.entity";
import { toBookRentalResponse } from "@modules/rental/domain/bookRentalViews";
import { Paginated } from "@shared/utils/database/repository.port";
import { PageRequestSchema } from "@shared/utils/domain/query.base";
import { z } from "zod";

const Input = z.object({
  page: PageRequestSchema,
  status: z.enum(RentalStatusEnum).optional(),
  // A client's own rentals; every one's for none
  userId: UUID.optional(),
});
type Input = z.output<typeof Input>;

export class PaginatedBookRentalsQuery extends Query(Input)<
  Paginated<Sent<typeof BookRentalContract>>
> {
  constructor(
    private readonly clock: Clock,
    private readonly bookRentalRepository: BookRentalRepository,
  ) {
    super();
  }

  protected pipeline({ page, ...filters }: Input) {
    return FPF.pipe(
      perform(this.bookRentalRepository).findAllPaginated({
        ...page,
        query: filters,
      }),
      RTE.map(({ data, ...paging }) => ({
        ...paging,
        data: data.map(
          FPF.flow(rentalDetailsOf(this.clock.now()), toBookRentalResponse),
        ),
      })),
    );
  }
}
injectable(PaginatedBookRentalsQuery, [Clock, BookRentalRepository]);
