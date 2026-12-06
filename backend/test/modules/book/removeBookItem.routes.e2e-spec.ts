import { createBook } from "@test/modules/book/createBook";
import { useE2eApp } from "@test/util/e2eApp";

import { executeTask } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { HttpStatus } from "@test/util/httpStatus";

let bookInfoRepository: BookInfoRepository;
const e2e = useE2eApp({ authCheck: new MockAuthCheckBuilder() });

beforeAll(async () => {
  bookInfoRepository = e2e.get(BookInfoRepository);

  await createBook(e2e.prisma, new BookInfoBuilder().withBookItems([]));
});

beforeEach(async () => {
  await e2e.prisma.bookItem.deleteMany();
});

describe("[e2e] DELETE /v1/bookInfos/item/:id", () => {
  const refusedRemove = (id: string) =>
    e2e.refusal.delete("bookInfos/item/:id", { params: { id } });

  it("Should respond 200 for deleted bookItem", async () => {
    const bookItem = new BookInfoBuilder().buildItem();

    await executeTask(bookInfoRepository.createBookItem(bookItem));

    await e2e.api.delete("bookInfos/item/:id", { params: { id: bookItem.id } });

    const bookItemAmount = await e2e.prisma.bookItem.count();
    expect(bookItemAmount).toBe(0);
  });

  it("Should respond 422 for invalid id", async () => {
    expect(await refusedRemove("fakeId")).toEqual({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
    });
  });

  it("Should respond 404 for bookItem not found", async () => {
    const bookItem = new BookInfoBuilder().withName("Test").build();
    expect(await refusedRemove(bookItem.id)).toEqual({
      status: HttpStatus.NOT_FOUND,
      code: "book.copyNotFound",
    });
  });
});
