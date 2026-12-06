import { executeTask } from "@elvis8899/kit-server";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createBook } from "@test/modules/book/createBook";
import { BookRentalBuilder } from "@test/modules/rental/bookRentalBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { useE2eApp } from "@test/util/e2eApp";

const authGuardMock = new MockAuthCheckBuilder();

let bookRentalRepository: BookRentalRepository;
const e2e = useE2eApp({ authCheck: authGuardMock.build() });

beforeAll(async () => {
  bookRentalRepository = e2e.get(BookRentalRepository);

  await createBook(e2e.prisma);
  await e2e.prisma.user.create({
    data: new UserBuilder().build(),
  });
});

beforeEach(async () => {
  authGuardMock.reset();
  await e2e.prisma.bookRentalDetails.deleteMany();
});

describe("[e2e] GET /v1/bookRentals", () => {
  const rentals = (page: number, limit: number) =>
    e2e.api.get("bookRentals", { query: { page, limit } });

  it("Should respond 200 with bookRental List", async () => {
    const {
      bookItem: _,
      user: __,
      ...bookRental
    } = new BookRentalBuilder().build();

    await executeTask(bookRentalRepository.save(bookRental));

    const page = await rentals(0, 10);
    expect(page.count).toBe(1);
    expect(page.data).toHaveLength(1);
  });

  it("Should respond 200 with bookRental List for client", async () => {
    authGuardMock
      .withSub(createTestId(TableNameEnum.User, 0))
      .withRole(UserRoleEnum.Client);
    const {
      bookItem: _,
      user: __,
      ...bookRental
    } = new BookRentalBuilder().build();

    await executeTask(bookRentalRepository.save(bookRental));

    const page = await rentals(0, 10);
    expect(page.count).toBe(1);
    expect(page.data).toHaveLength(1);
  });

  it("Should respond 200 with empty bookRental List for client without rentals", async () => {
    authGuardMock
      .withSub(createTestId(TableNameEnum.User, 1))
      .withRole(UserRoleEnum.Client);
    const {
      bookItem: _,
      user: __,
      ...bookRental
    } = new BookRentalBuilder().build();

    await executeTask(bookRentalRepository.save(bookRental));

    const page = await rentals(0, 10);
    expect(page.count).toBe(0);
    expect(page.data).toHaveLength(0);
  });

  it("Should respond 200 with empty list", async () => {
    const page = await rentals(1, 100);
    expect(page.count).toBe(0);
  });
});
