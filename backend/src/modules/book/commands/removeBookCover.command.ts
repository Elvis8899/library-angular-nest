import {
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { coverKey, coverOf } from "@modules/book/domain/bookCover";
import { bookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { FileStorage } from "@shared/storage/fileStorage";
import { removeUnusedRTE } from "@shared/storage/storedFiles";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class RemoveBookCover extends Command(Input) {
  constructor(
    private readonly bookInfoRepository: BookInfoRepository,
    private readonly storage: FileStorage,
  ) {
    super();
  }

  protected logged({ id }: z.input<typeof Input>) {
    return id;
  }

  protected pipeline({ id }: Input) {
    return FPF.pipe(
      orFail(
        perform(this.bookInfoRepository).findById(id),
        bookInfoNotFoundException,
      ),
      RTE.bindTo("book"),
      RTE.bind("cover", ({ book }) => RTE.fromEither(coverOf(book))),

      //Take it off the book, then remove the file
      RTE.tap(({ book, cover }) =>
        perform(this.bookInfoRepository).changeCover(book.id, cover, null),
      ),
      RTE.tap(({ book, cover }) =>
        removeUnusedRTE(this.storage, coverKey(book.id, cover)),
      ),

      RTE.tap(({ book }) =>
        changedRTE({ resource: Resource.Books, key: book.id }),
      ),
      RTE.asUnit,
    );
  }
}
injectable(RemoveBookCover, [BookInfoRepository, FileStorage]);
