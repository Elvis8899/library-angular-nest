import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { BookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import { GetBookInfoByIdQuery } from "@modules/book/queries/getBookInfoById.query";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { seedBook } from "@test/modules/book/createBook";
import { useHandlerModule } from "@test/util/handlerModule";

//Adapters

describe("[Unit] List BookInfos", () => {
  const ctx = useHandlerModule(
    { providers: [GetBookInfoByIdQuery] },
    (get) => ({
      bookInfoRepository: get(BookInfoRepository),
      getBookInfoByIdQuery: get(GetBookInfoByIdQuery),
    }),
  );

  it("Should get bookInfo if he exists", async () => {
    //Given a valid query
    const bookInfo = new BookInfoBuilder().build();

    const query = { id: bookInfo.id };

    //With bookInfos in database
    await seedBook(ctx.bookInfoRepository, bookInfo);

    //When we get bookInfo id
    const result = await ctx.getBookInfoByIdQuery.execute(query);
    //Then it should show his data
    expect(result.id).toBe(bookInfo.id);
  });

  it("Shouldnt get bookInfo if id is invalid", async () => {
    //Given a valid query
    const query = { id: "00000000-0000-0000-0001-000000000000" };

    //With bookInfos in database
    const bookInfo = new BookInfoBuilder(1).build();
    await seedBook(ctx.bookInfoRepository, bookInfo);

    //When get bookInfo
    const resultPromise = ctx.getBookInfoByIdQuery.execute(query);
    //Then it should show a list of bookInfos

    await expect(resultPromise).rejects.toBeInstanceOf(
      BookInfoNotFoundException,
    );
  });

  it("Shouldnt get bookInfo if there isnt bookInfos", async () => {
    //Given a valid query and no bookInfos in database

    const bookInfo = new BookInfoBuilder(1).build();
    const query = { id: bookInfo.id };

    //When we list bookInfos
    const resultPromise = ctx.getBookInfoByIdQuery.execute(query);
    //Then it should throw an BookInfoNotFoundException
    await expect(resultPromise).rejects.toBeInstanceOf(
      BookInfoNotFoundException,
    );
  });
});
