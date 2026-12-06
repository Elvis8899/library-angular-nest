import { executeTask } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

let bookInfoRepository: BookInfoRepository;
const e2e = useE2eApp({
  authCheck: new MockAuthCheckBuilder(),
  resetEachTest: true,
});

beforeAll(() => {
  bookInfoRepository = e2e.get(BookInfoRepository);
});

describe("[e2e] GET /v1/bookInfos/:id", () => {
  it("Should respond 200 with bookInfo", async () => {
    const bookInfo = new BookInfoBuilder().withName("Test").build();
    await executeTask(bookInfoRepository.save(bookInfo));

    const answer = await e2e.api.get("bookInfos/:id", {
      params: { id: bookInfo.id },
    });
    expect(answer.id).toBe(bookInfo.id);
  });

  it("Should respond 404 when bookInfo not found", async () => {
    expect(
      await e2e.refusal.get("bookInfos/:id", {
        params: { id: "00000000-0000-0000-0000-000000000000" },
      }),
    ).toEqual({ status: HttpStatus.NOT_FOUND, code: "book.notFound" });
  });
});
