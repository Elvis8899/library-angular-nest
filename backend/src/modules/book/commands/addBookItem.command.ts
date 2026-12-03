import {
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  publishRTE,
  RealUUIDGeneratorService,
  RTE,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { bookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import {
  BookItemInput,
  newBookItem,
} from "@modules/book/domain/bookItem.entity";
import { bookItemCreated } from "@modules/book/domain/events/bookItemCreated.event";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ bookItem: BookItemInput });
type Input = z.output<typeof Input>;

export class AddBookItem extends Command(Input) {
  constructor(
    private readonly clock: Clock,
    private readonly uuidGeneratorService: RealUUIDGeneratorService,
    private readonly bookInfoRepository: BookInfoRepository,
  ) {
    super();
  }

  protected logged({ bookItem }: z.input<typeof Input>): unknown {
    return bookItem;
  }

  protected pipeline({ bookItem: input }: Input) {
    return FPF.pipe(
      //Validate BookInfo exists, then build the copy
      orFail(
        perform(this.bookInfoRepository).findById(input.bookId),
        bookInfoNotFoundException,
      ),
      RTE.map(() =>
        newBookItem(
          this.uuidGeneratorService.generateUUID(),
          input,
          this.clock.now(),
        ),
      ),

      //Store entity
      RTE.tap(perform(this.bookInfoRepository).createBookItem),

      RTE.tap(publishRTE(bookItemCreated)),
      RTE.tap((bookItem) =>
        changedRTE({ resource: Resource.Books, key: bookItem.bookId }),
      ),
      RTE.asUnit,
    );
  }
}
injectable(AddBookItem, [Clock, RealUUIDGeneratorService, BookInfoRepository]);
