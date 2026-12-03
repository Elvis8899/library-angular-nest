import {
  DomainEventPublisher,
  executeTask,
  HttpError,
} from "@elvis8899/kit-server";
import { CreateBookInfo } from "@modules/book/commands/createBookInfo.command";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import {
  Resource,
  RESOURCE_CHANGED,
} from "@shared/domainEventPublisher/resourceChanged.event";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { useHandlerModule } from "@test/util/handlerModule";

//Adapters

describe("[Unit] Create BookInfo", () => {
  const ctx = useHandlerModule({ providers: [CreateBookInfo] }, (get) => ({
    bookInfoRepository: get(BookInfoRepository),
    createBookInfoHandler: get(CreateBookInfo),
    eventBookInfo: get(DomainEventPublisher),
  }));

  it("Should create bookInfo if bookInfo is valid", async () => {
    //Given a potentially valid bookInfo
    const bookInfo = new BookInfoBuilder().buildCreateDTO();

    //When we create a bookInfo
    const resultPromise = ctx.createBookInfoHandler.execute({ book: bookInfo });

    //Then it should have created a bookInfo
    const { id } = await resultPromise;

    const bookInfos = await executeTask(ctx.bookInfoRepository.findAll());
    expect(bookInfos.map((book) => book.id)).toEqual([id]);
  });

  it("Should emit domain event when bookInfo is created", async () => {
    //Given a potentially valid name

    const spy = vi.spyOn(ctx.eventBookInfo, "publishEvent");

    const bookInfo = new BookInfoBuilder().buildCreateDTO();
    //When we create a bookInfo
    await ctx.createBookInfoHandler.execute({ book: bookInfo });

    //Then it should have created a bookInfo and emitted an event
    // Its event, then the screens' reload
    expect(spy).toHaveBeenCalledTimes(2);
    expect(
      spy.mock.calls.slice(1).map(([event]) => ({
        resource: event.eventKey === RESOURCE_CHANGED && event.payload.resource,
      })),
    ).toEqual([{ resource: Resource.Books }]);
  });

  it.each([-1, 12.345])(
    "Should not create bookInfo with price %s",
    async (price) => {
      const bookInfo = new BookInfoBuilder().withPrice(price).buildCreateDTO();

      const resultPromise = ctx.createBookInfoHandler.execute({
        book: bookInfo,
      });

      await expect(resultPromise).rejects.toBeInstanceOf(HttpError);
      const bookInfos = await executeTask(ctx.bookInfoRepository.findAll());
      expect(bookInfos).toEqual([]);
    },
  );
});
