import { FPF } from "@elvis8899/kit-server";
import { createBook } from "@test/modules/book/createBook";
import { useE2eApp } from "@test/util/e2eApp";

import { executeTask } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { BookItemStatus } from "@modules/book/domain/bookItem.entity";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { BookRentalBuilder } from "@test/modules/rental/bookRentalBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { HttpStatus } from "@test/util/httpStatus";
let bookInfoRepository: BookInfoRepository;

const bookRentalBuilder = new BookRentalBuilder(0);
const authGuardMock = new MockAuthCheckBuilder();

const e2e = useE2eApp({ authCheck: authGuardMock.build() });

beforeAll(async () => {
  bookInfoRepository = e2e.get(BookInfoRepository);

  await createBook(e2e.prisma);
  await e2e.prisma.user.create({
    data: new UserBuilder().build(),
  });
});

beforeEach(async () => {
  await e2e.prisma.bookRentalDetails.deleteMany();
  authGuardMock.reset();
});

describe("[e2e] POST /v1/bookRentals/rent", () => {
  const v1Route = "/v1/bookRentals/rent";

  it("Should respond 201 for a valid bookInfo", async () => {
    const bookRental = bookRentalBuilder.buildCreateDTO();
    await expect(
      e2e.api.post("bookRentals/rent", { body: bookRental }),
    ).resolves.toBeUndefined();
  });

  it("Should respond 404 if user is client and id doesnt match", async () => {
    authGuardMock
      .withSub(createTestId(TableNameEnum.User, 2))
      .withRole(UserRoleEnum.Client);
    const bookRental = bookRentalBuilder.buildCreateDTO();
    expect(
      await e2e.refusal.post("bookRentals/rent", { body: bookRental }),
    ).toEqual({ status: HttpStatus.NOT_FOUND, code: "user.notFound" });
  });

  it("Should respond 409 if the book item is already rented", async () => {
    // Given a potentially valid book rental
    const bookRental = bookRentalBuilder
      .withBookItemId(createTestId(TableNameEnum.BookItem, 1))
      .buildCreateDTO();
    // and book is not available
    await executeTask(
      bookInfoRepository.save(
        new BookInfoBuilder(1)
          .withBookItems([
            {
              id: createTestId(TableNameEnum.BookItem, 1),
              status: BookItemStatus.Rented,
              bookId: createTestId(TableNameEnum.BookInfo, 1),
            },
          ])
          .build(),
      ),
    );
    expect(
      await e2e.refusal.post("bookRentals/rent", { body: bookRental }),
    ).toEqual({ status: HttpStatus.CONFLICT, code: "rental.unavailable" });
  });

  it.each([
    { invalid: "a missing book item id", bookItemId: undefined },
    {
      invalid: "a book item id that isn't a string",
      bookItemId: FPF.unsafeCoerce<number, string>(1),
    },
  ])("Should respond 422 for $invalid", async ({ bookItemId }) => {
    const { userId } = bookRentalBuilder.buildCreateDTO();
    const bookRental = { userId, bookItemId };
    // A body its contract refuses, past the typed calls
    const response = await e2e.http().post(v1Route).send(bookRental);
    expect(response.status).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  });
});
