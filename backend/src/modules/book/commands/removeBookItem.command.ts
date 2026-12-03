import {
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  publishRTE,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import {
  availableBookItemNotFoundException,
  bookItemNotFoundException,
} from "@modules/book/domain/bookInfo.errors";
import { ensureAvailable } from "@modules/book/domain/bookItem.entity";
import { bookItemRemoved } from "@modules/book/domain/events/bookItemRemoved.event";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class RemoveBookItem extends Command(Input) {
  constructor(private readonly bookInfoRepository: BookInfoRepository) {
    super();
  }

  protected logged({ id }: z.input<typeof Input>): unknown {
    return id;
  }

  protected pipeline({ id }: Input) {
    return FPF.pipe(
      //Validate BookItem exists and is available
      orFail(
        perform(this.bookInfoRepository).findBookItemById(id),
        bookItemNotFoundException,
      ),
      RTE.chainEitherK(ensureAvailable(availableBookItemNotFoundException)),

      //Delete entity, refused if it was rented meanwhile
      RTE.tap((bookItem) =>
        perform(this.bookInfoRepository).deleteBookItem(bookItem.id),
      ),

      RTE.tap(publishRTE(bookItemRemoved)),
      RTE.tap(() => changedRTE({ resource: Resource.Books })),
      RTE.asUnit,
    );
  }
}
injectable(RemoveBookItem, [BookInfoRepository]);
