import { useE2eApp } from "@test/util/e2eApp";

import { executeTask } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { HttpStatus } from "@test/util/httpStatus";

let bookInfoRepository: BookInfoRepository;
const e2e = useE2eApp({
  authCheck: new MockAuthCheckBuilder(),
  resetEachTest: true,
});

beforeAll(() => {
  bookInfoRepository = e2e.get(BookInfoRepository);
});

describe("[e2e] DELETE /v1/bookInfos/:id", () => {
  const refusedDelete = (id: string) =>
    e2e.refusal.delete("bookInfos/:id", { params: { id } });

  it("Should respond 200 for deleted bookInfo", async () => {
    const bookInfo = new BookInfoBuilder().withName("Test").build();
    await executeTask(bookInfoRepository.save(bookInfo));

    await e2e.api.delete("bookInfos/:id", { params: { id: bookInfo.id } });

    const bookInfoAmount = await e2e.prisma.bookInfo.count();
    expect(bookInfoAmount).toBe(0);
  });

  it("Should respond 422 for invalid id", async () => {
    expect(await refusedDelete("fakeId")).toEqual({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
    });
  });

  it("Should respond 404 for bookInfo not found", async () => {
    const bookInfo = new BookInfoBuilder().withName("Test").build();
    expect(await refusedDelete(bookInfo.id)).toEqual({
      status: HttpStatus.NOT_FOUND,
      code: "book.notFound",
    });
  });
});
