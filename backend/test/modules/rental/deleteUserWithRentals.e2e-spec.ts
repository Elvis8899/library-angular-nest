import { executeTask } from "@elvis8899/kit-server";
import { RentalStatusEnum } from "@modules/rental/domain/bookRental.entity";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createRental } from "@test/modules/rental/createRental";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

// The user module's rule that rentals add: deleting a user would cascade to
// an unfinished rental and leave its book item rented

let userRepository: UserRepository;
const e2e = useE2eApp({
  authCheck: new MockAuthCheckBuilder(),
  resetEachTest: true,
});

beforeAll(() => {
  userRepository = e2e.get(UserRepository);
});

describe("[e2e] DELETE /v1/users/:id with rentals", () => {
  it("Should respond 409 for a user with an unfinished rental", async () => {
    const user = new UserBuilder().withName("Test").build();
    await executeTask(userRepository.save(user));
    await createRental(e2e.prisma, user.id, RentalStatusEnum.Rented);

    expect(
      await e2e.refusal.delete("users/:id", { params: { id: user.id } }),
    ).toEqual({ status: HttpStatus.CONFLICT, code: "user.hasActiveRentals" });
    expect(await e2e.prisma.user.count()).toBe(1);
  });
});
