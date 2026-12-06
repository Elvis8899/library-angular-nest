import { createBook } from "@test/modules/book/createBook";
import { useE2eApp } from "@test/util/e2eApp";

import { executeTask } from "@elvis8899/kit-server";
import { BookItemStatus } from "@modules/book/domain/bookItem.entity";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import { RentalStatusEnum } from "@modules/rental/domain/bookRental.entity";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { BookRentalBuilder } from "@test/modules/rental/bookRentalBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { HttpStatus } from "@test/util/httpStatus";
let bookRentalRepository: BookRentalRepository;

const bookRentalBuilder = new BookRentalBuilder(0);
const authGuardMock = new MockAuthCheckBuilder();

const e2e = useE2eApp({ authCheck: authGuardMock.build() });

beforeAll(async () => {
  bookRentalRepository = e2e.get(BookRentalRepository);

  await createBook(
    e2e.prisma,
    new BookInfoBuilder().withBookItems([
      {
        id: createTestId(TableNameEnum.BookItem, 0),
        status: BookItemStatus.Rented,
        bookId: createTestId(TableNameEnum.BookInfo, 0),
      },
      {
        id: createTestId(TableNameEnum.BookItem, 1),
        status: BookItemStatus.Available,
        bookId: createTestId(TableNameEnum.BookInfo, 0),
      },
    ]),
  );

  const {
    bookItem: _bookItem,
    user: _user,
    ...bookRental
  } = bookRentalBuilder.build();
  await e2e.prisma.user.create({
    data: new UserBuilder().build(),
  });
  await e2e.prisma.bookRentalDetails.create({
    data: bookRental,
  });
});

beforeEach(() => {
  authGuardMock.reset();
});

describe("[e2e] PUT /v1/bookRentals/return/:id", () => {
  const returnRental = (id: string) =>
    e2e.api.put("bookRentals/return/:id", { params: { id } });
  const refusedReturn = (id: string) =>
    e2e.refusal.put("bookRentals/return/:id", { params: { id } });

  it("Should respond 404 when a client returns another user's rental", async () => {
    // Given a client who does not own the rental
    authGuardMock
      .withRole(UserRoleEnum.Client)
      .withSub(createTestId(TableNameEnum.User, 5));

    const refusal = await refusedReturn(
      createTestId(TableNameEnum.BookRentalDetails, 0),
    );

    // Then it is reported as not found and the rental stays active
    expect(refusal).toEqual({
      status: HttpStatus.NOT_FOUND,
      code: "rental.notFound",
    });
    const rental = await e2e.prisma.bookRentalDetails.findUnique({
      where: { id: createTestId(TableNameEnum.BookRentalDetails, 0) },
    });
    expect(rental?.rentalStatus).toBe(RentalStatusEnum.Rented);
  });

  it("Should respond 200 for a valid bookInfo", async () => {
    await expect(
      returnRental(createTestId(TableNameEnum.BookRentalDetails, 0)),
    ).resolves.toBeUndefined();
  });

  it("Should respond 409 for a rental already returned", async () => {
    // Given a potentially valid book rental
    const bookRental = bookRentalBuilder
      .withBookItemId(createTestId(TableNameEnum.BookItem, 1))
      .withStatus(RentalStatusEnum.Finished)
      .build();
    // and book is not available
    await executeTask(bookRentalRepository.save(bookRental));
    expect(
      await refusedReturn(createTestId(TableNameEnum.BookRentalDetails, 0)),
    ).toEqual({ status: HttpStatus.CONFLICT, code: "rental.finished" });
  });

  it("Should respond 404 for invalid rental not in system", async () => {
    expect(
      await refusedReturn(createTestId(TableNameEnum.BookRentalDetails, 99)),
    ).toEqual({ status: HttpStatus.NOT_FOUND, code: "rental.notFound" });
  });

  it("Should respond 200 when a client returns their own rental", async () => {
    // Given an active rental owned by the client
    const ownRental = new BookRentalBuilder(1)
      .withBookItemId(createTestId(TableNameEnum.BookItem, 1))
      .build();
    await executeTask(bookRentalRepository.rent(ownRental));
    authGuardMock
      .withRole(UserRoleEnum.Client)
      .withSub(createTestId(TableNameEnum.User, 0));

    await expect(returnRental(ownRental.id)).resolves.toBeUndefined();
  });
});
