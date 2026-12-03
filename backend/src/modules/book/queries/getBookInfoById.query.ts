import {
  Query,
  UUID,
  injectable,
  orFail,
  perform,
} from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { BookInfo } from "@modules/book/domain/bookInfo.entity";
import { bookInfoNotFoundException } from "@modules/book/domain/bookInfo.errors";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class GetBookInfoByIdQuery extends Query(Input)<BookInfo> {
  constructor(private readonly bookInfoRepository: BookInfoRepository) {
    super();
  }

  /**
   * In read model we don't need to execute
   * any business logic, so we can bypass
   * domain and repository layers completely
   * and execute query directly
   */
  protected pipeline({ id }: Input) {
    return orFail(
      perform(this.bookInfoRepository).findById(id),
      bookInfoNotFoundException,
    );
  }
}
injectable(GetBookInfoByIdQuery, [BookInfoRepository]);
