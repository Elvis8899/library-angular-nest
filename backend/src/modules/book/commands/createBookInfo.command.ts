import {
  Clock,
  Command,
  FPF,
  injectable,
  perform,
  publishRTE,
  RealUUIDGeneratorService,
  RTE,
} from "@elvis8899/kit-server";
import { Created, Resource, Sent } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import {
  BookDetails,
  registerBook,
} from "@modules/book/domain/bookInfo.entity";
import { bookInfoCreated } from "@modules/book/domain/events/bookInfoCreated.event";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ book: BookDetails });
type Input = z.output<typeof Input>;

export class CreateBookInfo extends Command(Input)<Sent<typeof Created>> {
  constructor(
    private readonly clock: Clock,
    private readonly uuidGeneratorService: RealUUIDGeneratorService,
    private readonly bookInfoRepository: BookInfoRepository,
  ) {
    super();
  }

  protected logged({ book }: z.input<typeof Input>): unknown {
    return book;
  }

  protected pipeline({ book }: Input) {
    return FPF.pipe(
      //Build the book
      RTE.right(
        registerBook(
          this.uuidGeneratorService.generateUUID(),
          book,
          this.clock.now(),
        ),
      ),

      //Store entity
      RTE.tap(perform(this.bookInfoRepository).save),

      RTE.tap(publishRTE(bookInfoCreated)),
      RTE.tap((bookInfo) =>
        changedRTE({ resource: Resource.Books, key: bookInfo.id }),
      ),
      // The id, for its cover (PUT bookInfos/:id/cover)
      RTE.map(({ id }) => ({ id })),
    );
  }
}
injectable(CreateBookInfo, [
  Clock,
  RealUUIDGeneratorService,
  BookInfoRepository,
]);
