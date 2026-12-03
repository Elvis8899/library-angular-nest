import {
  Command,
  FPF,
  given,
  injectable,
  orFail,
  perform,
  RealUUIDGeneratorService,
  RTE,
  Upload,
  UUID,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import {
  coverKey,
  coverTypeOf,
  storedCoverKey,
} from "@modules/book/domain/bookCover";
import { bookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { FileStorage } from "@shared/storage/fileStorage";
import { removeUnsavedRTE, removeUnusedRTE } from "@shared/storage/storedFiles";
import { z } from "zod";

const Input = z.object({ id: UUID, upload: given<Upload>() });
type Input = z.output<typeof Input>;

export class ChangeBookCover extends Command(Input) {
  constructor(
    private readonly uuidGeneratorService: RealUUIDGeneratorService,
    private readonly bookInfoRepository: BookInfoRepository,
    private readonly storage: FileStorage,
  ) {
    super();
  }

  // Not the bytes
  protected logged({ id, upload }: z.input<typeof Input>) {
    return { id, name: upload.name, size: upload.body.length };
  }

  protected pipeline({ id, upload }: Input) {
    return FPF.pipe(
      RTE.right({ cover: this.uuidGeneratorService.generateUUID() }),
      RTE.bind("book", () =>
        orFail(
          perform(this.bookInfoRepository).findById(id),
          bookInfoNotFoundException,
        ),
      ),
      RTE.bind("type", () => RTE.fromEither(coverTypeOf(upload))),

      //Store the file, then point the book to it; a file the book didn't
      //take is removed
      RTE.tap(({ book, cover, type }) =>
        perform(this.storage).put(coverKey(book.id, cover), upload.body, type),
      ),
      RTE.tap(({ book, cover }) =>
        FPF.pipe(
          perform(this.bookInfoRepository).changeCover(
            book.id,
            book.cover,
            cover,
          ),
          RTE.orElseW(removeUnsavedRTE(this.storage, coverKey(book.id, cover))),
        ),
      ),
      // The version it replaced, which nothing reads any more
      RTE.tap(({ book }) =>
        removeUnusedRTE(this.storage, storedCoverKey(book)),
      ),

      RTE.tap(({ book }) =>
        changedRTE({ resource: Resource.Books, key: book.id }),
      ),
      RTE.asUnit,
    );
  }
}
injectable(ChangeBookCover, [
  RealUUIDGeneratorService,
  BookInfoRepository,
  FileStorage,
]);
