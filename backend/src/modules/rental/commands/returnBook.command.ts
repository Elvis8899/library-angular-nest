import {
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  publishRTE,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import {
  ensureOwnedBy,
  finishRental,
} from "@modules/rental/domain/bookRental.entity";
import { bookRentalNotFoundException } from "@modules/rental/domain/bookRental.errors";
import { bookReturned } from "@modules/rental/domain/events/bookReturned.event";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({
  id: UUID,
  // When set, the rental must belong to this user (a client, who may only
  // return their own rentals)
  ownerId: z.string().optional(),
});
type Input = z.output<typeof Input>;

export class ReturnBookCommand extends Command(Input) {
  constructor(
    private readonly clock: Clock,
    private readonly bookRentalRepository: BookRentalRepository,
  ) {
    super();
  }

  protected logged({ id }: z.input<typeof Input>): unknown {
    return id;
  }

  protected pipeline(command: Input) {
    return FPF.pipe(
      //Validate BookRental exists and belongs to the requester
      orFail(
        perform(this.bookRentalRepository).findById(command.id),
        bookRentalNotFoundException,
      ),
      RTE.chainEitherK(ensureOwnedBy(command.ownerId)),

      //Finish the rental, which must be active
      RTE.chainEitherK(finishRental(this.clock.now())),

      //Store it and make book item available atomically
      RTE.tap(perform(this.bookRentalRepository).finish),

      RTE.tap(publishRTE(bookReturned)),
      RTE.tap(() =>
        changedRTE(
          { resource: Resource.Rentals },
          // The copy is available again
          { resource: Resource.Books },
        ),
      ),
      RTE.asUnit,
    );
  }
}
injectable(ReturnBookCommand, [Clock, BookRentalRepository]);
