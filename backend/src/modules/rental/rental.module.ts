import { defineModule, Provider, Token } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { RentBookCommand } from "@modules/rental/commands/rentBook.command";
import { ReturnBookCommand } from "@modules/rental/commands/returnBook.command";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import { RealBookRentalRepository } from "@modules/rental/database/realBookRental.repository";
import { PaginatedBookRentalsQuery } from "@modules/rental/queries/paginatedBookRentals.query";
import { rentalBindings } from "@modules/rental/rental.bindings";
import { UserRepository } from "@modules/user/database/user.repository.port";

const commands = [RentBookCommand, ReturnBookCommand];
const queries = [PaginatedBookRentalsQuery];
const repositories = [
  { provide: BookRentalRepository, useClass: RealBookRentalRepository },
];

const providers: readonly Provider[] = [
  ...commands,
  ...queries,
  ...repositories,
];

// What it takes of other modules' providers: who rents (user) and the
// copies rented (book)
const uses: readonly Token[] = [UserRepository, BookInfoRepository];

/** The rentals of the books' copies (Lending example). */
export const rentalModule = defineModule({
  name: "rental",
  providers,
  uses,
  routes: rentalBindings,
});
