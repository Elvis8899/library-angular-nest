import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import { FakeBookRentalRepository } from "@modules/rental/database/fakeBookRental.repository";
import { RealBookRentalRepository } from "@modules/rental/database/realBookRental.repository";
import { portBinding } from "@shared/utils/database/portBinding";

/** BookRentalRepository's adapters (`portBinding.ts`): its fake writes
 * through the book and user fakes. */
export const bookRentalPorts = portBinding({
  port: BookRentalRepository,
  real: RealBookRentalRepository,
  fake: FakeBookRentalRepository,
});
