import {
  bindAll,
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  publishRTE,
  RealUUIDGeneratorService,
  RTE,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import {
  newRental,
  RentalInput,
  startRental,
} from "@modules/rental/domain/bookRental.entity";
import { bookRentalNotAvailableException } from "@modules/rental/domain/bookRental.errors";
import { bookRented } from "@modules/rental/domain/events/bookRented.event";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ rental: RentalInput });
type Input = z.output<typeof Input>;

export class RentBookCommand extends Command(Input) {
  constructor(
    private readonly clock: Clock,
    private readonly uuidGeneratorService: RealUUIDGeneratorService,
    private readonly bookRentalRepository: BookRentalRepository,
    private readonly bookInfoRepository: BookInfoRepository,
    private readonly userRepository: UserRepository,
  ) {
    super();
  }

  protected logged({ rental }: z.input<typeof Input>): unknown {
    return rental;
  }

  protected pipeline({ rental: input }: Input) {
    return FPF.pipe(
      RTE.right({
        rental: newRental(
          this.uuidGeneratorService.generateUUID(),
          input,
          this.clock.now(),
        ),
      }),

      //The user must exist, and the book item be available
      bindAll(({ rental }) => ({
        user: orFail(
          perform(this.userRepository).findById(rental.userId),
          userNotFoundException,
        ),
        bookItem: orFail(
          perform(this.bookInfoRepository).findBookItemById(rental.bookItemId),
          bookRentalNotAvailableException,
        ),
      })),

      //Start the rental of the book item
      RTE.chainEitherK(({ rental, bookItem }) => startRental(rental)(bookItem)),

      //Mark book item as rented and store rental atomically
      RTE.tap(perform(this.bookRentalRepository).rent),

      RTE.tap(publishRTE(bookRented)),
      RTE.tap(() =>
        changedRTE(
          { resource: Resource.Rentals },
          // A copy is no longer available
          { resource: Resource.Books },
        ),
      ),
      RTE.asUnit,
    );
  }
}
injectable(RentBookCommand, [
  Clock,
  RealUUIDGeneratorService,
  BookRentalRepository,
  BookInfoRepository,
  UserRepository,
]);
