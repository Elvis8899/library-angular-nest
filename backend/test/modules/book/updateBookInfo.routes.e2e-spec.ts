import { FPF } from "@elvis8899/kit-server";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

import { executeTask } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
let bookInfoRepository: BookInfoRepository;
const bookInfoBuilder = new BookInfoBuilder();
const originalBookInfo = bookInfoBuilder.withName("Test").build();

const e2e = useE2eApp({
  authCheck: new MockAuthCheckBuilder(),
  resetEachTest: true,
});

beforeAll(() => {
  bookInfoRepository = e2e.get(BookInfoRepository);
});

beforeEach(async () => {
  bookInfoBuilder.reset();
  await executeTask(bookInfoRepository.save(originalBookInfo));
});

describe("[e2e] PUT /v1/bookInfos/{bookInfoId}", () => {
  const params = { id: originalBookInfo.id };

  it("Should respond 200 updated for a valid bookInfo", async () => {
    const bookInfoDTO = bookInfoBuilder.buildCreateDTO();
    await expect(
      e2e.api.put("bookInfos/:id", { params, body: bookInfoDTO }),
    ).resolves.toBeUndefined();
  });

  it.each([
    { invalid: "an empty name", name: "" },
    {
      invalid: "a name that isn't a string",
      name: FPF.unsafeCoerce<number, string>(1),
    },
  ])("Should respond 422 for $invalid", async ({ name }) => {
    const bookInfoDTO = bookInfoBuilder.withName(name).buildCreateDTO();
    expect(
      await e2e.refusal.put("bookInfos/:id", { params, body: bookInfoDTO }),
    ).toEqual({ status: HttpStatus.UNPROCESSABLE_ENTITY });
  });
});
