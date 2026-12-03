import {
  Clock,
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
  BookDetails,
  changeBookDetails,
} from "@modules/book/domain/bookInfo.entity";
import { bookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import { bookInfoUpdated } from "@modules/book/domain/events/bookInfoUpdated.event";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ id: UUID, changes: BookDetails });
type Input = z.output<typeof Input>;

export class UpdateBookInfo extends Command(Input) {
  constructor(
    private readonly clock: Clock,
    private readonly bookInfoRepository: BookInfoRepository,
  ) {
    super();
  }

  protected logged({ id, changes }: z.input<typeof Input>): unknown {
    return { id, ...changes };
  }

  protected pipeline(command: Input) {
    return FPF.pipe(
      RTE.right(command),

      //Validate BookInfo exists, then apply the changes
      RTE.bind("before", ({ id }) =>
        orFail(
          perform(this.bookInfoRepository).findById(id),
          bookInfoNotFoundException,
        ),
      ),
      RTE.map(({ before, changes }) =>
        changeBookDetails(changes, this.clock.now())(before),
      ),

      //Store entity
      RTE.tap(perform(this.bookInfoRepository).save),

      RTE.tap(publishRTE(bookInfoUpdated)),
      RTE.tap((bookInfo) =>
        changedRTE({ resource: Resource.Books, key: bookInfo.id }),
      ),
      RTE.asUnit,
    );
  }
}
injectable(UpdateBookInfo, [Clock, BookInfoRepository]);
