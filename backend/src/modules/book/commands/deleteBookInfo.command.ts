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
import { storedCoverKey } from "@modules/book/domain/bookCover";
import { bookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import { bookInfoDeleted } from "@modules/book/domain/events/bookInfoDeleted.event";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { FileStorage } from "@shared/storage/fileStorage";
import { removeUnusedRTE } from "@shared/storage/storedFiles";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class DeleteBookInfo extends Command(Input) {
  constructor(
    private readonly bookInfoRepository: BookInfoRepository,
    private readonly storage: FileStorage,
  ) {
    super();
  }

  protected logged({ id }: z.input<typeof Input>): unknown {
    return id;
  }

  protected pipeline({ id }: Input) {
    return FPF.pipe(
      //Validate BookInfo exists
      orFail(
        perform(this.bookInfoRepository).findById(id),
        bookInfoNotFoundException,
      ),

      //Delete entity
      RTE.tap((bookInfo) =>
        perform(this.bookInfoRepository).deleteById(bookInfo.id),
      ),

      // Its cover, which nothing reads any more
      RTE.tap((bookInfo) =>
        removeUnusedRTE(this.storage, storedCoverKey(bookInfo)),
      ),

      RTE.tap(publishRTE(bookInfoDeleted)),
      RTE.tap(() => changedRTE({ resource: Resource.Books })),
      RTE.asUnit,
    );
  }
}
injectable(DeleteBookInfo, [BookInfoRepository, FileStorage]);
