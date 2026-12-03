import { FPF } from "@elvis8899/kit-server";
import { BookRentalRentedEvent } from "@modules/rental/domain/events/bookRented.event";
import { BookRentalReturnedEvent } from "@modules/rental/domain/events/bookReturned.event";

export const AllRentalEvents = FPF.tuple(
  BookRentalReturnedEvent,
  BookRentalRentedEvent,
);
