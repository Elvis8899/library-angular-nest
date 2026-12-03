import {
  FPF,
  FileContent,
  O,
  Query,
  RTE,
  UUID,
  injectable,
  orFail,
  perform,
} from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { coverKey } from "@modules/book/domain/bookCover";
import {
  bookCoverNotFoundException,
  bookInfoNotFoundException,
} from "@modules/book/domain/bookInfo.errors";
import { FileStorage } from "@shared/storage/fileStorage";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class BookCoverQuery extends Query(Input)<FileContent> {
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
      RTE.chain((book) =>
        FPF.pipe(
          O.fromNullable(book.cover),
          RTE.fromOption(bookCoverNotFoundException),
          // A cover whose file is gone is none either
          RTE.chain((cover) =>
            orFail(
              perform(this.storage).get(coverKey(book.id, cover)),
              bookCoverNotFoundException,
            ),
          ),
        ),
      ),
      // Its type, from its bytes when it was stored
      RTE.map(({ body, contentType }) => ({ mimeType: contentType, body })),
    );
  }
}
injectable(BookCoverQuery, [BookInfoRepository, FileStorage]);
