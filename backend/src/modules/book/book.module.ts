import { defineModule, onDomainEvent, Provider } from "@elvis8899/kit-server";
import { bookBindings } from "@modules/book/book.bindings";
import { AddBookItem } from "@modules/book/commands/addBookItem.command";
import { ChangeBookCover } from "@modules/book/commands/changeBookCover.command";
import { CreateBookInfo } from "@modules/book/commands/createBookInfo.command";
import { DeleteBookInfo } from "@modules/book/commands/deleteBookInfo.command";
import { RemoveBookCover } from "@modules/book/commands/removeBookCover.command";
import { RemoveBookItem } from "@modules/book/commands/removeBookItem.command";
import { UpdateBookInfo } from "@modules/book/commands/updateBookInfo.command";
import { bookInfoPorts } from "@modules/book/database/book.ports";
import { BOOK_INFO_CREATED } from "@modules/book/domain/events/bookInfoCreated.event";
import { BookCoverQuery } from "@modules/book/queries/bookCover.query";
import { GetBookInfoByIdQuery } from "@modules/book/queries/getBookInfoById.query";
import { PaginatedBookInfosQuery } from "@modules/book/queries/paginatedBookInfos.query";
import { AddFirstBookItemSubscriber } from "@modules/book/subscribers/addFirstBookItem.subscriber";
import { repositoryOf } from "@shared/utils/database/portBinding";

const commands = [
  CreateBookInfo,
  UpdateBookInfo,
  DeleteBookInfo,
  AddBookItem,
  RemoveBookItem,
  ChangeBookCover,
  RemoveBookCover,
];
const queries = [PaginatedBookInfosQuery, GetBookInfoByIdQuery, BookCoverQuery];
const subscribers = [AddFirstBookItemSubscriber];
const repositories = [repositoryOf(bookInfoPorts)];

const providers: readonly Provider[] = [
  ...commands,
  ...queries,
  ...subscribers,
  ...repositories,
];

/** The books and their copies (Lending example). */
export const bookModule = defineModule({
  name: "book",
  providers,
  routes: bookBindings,
  subscriptions: [
    onDomainEvent(
      BOOK_INFO_CREATED,
      AddFirstBookItemSubscriber,
      (subscriber, payload) => subscriber.addFirstBookItem(payload),
    ),
  ],
});
