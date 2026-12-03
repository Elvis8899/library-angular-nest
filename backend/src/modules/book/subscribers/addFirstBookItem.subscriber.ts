import { injectable, run, UseCases } from "@elvis8899/kit-server";
import { AddBookItem } from "@modules/book/commands/addBookItem.command";
import { BookInfoCreatedEvent } from "@modules/book/domain/events/bookInfoCreated.event";

// Policy: a new book starts with one copy on the shelf (book.module's
// subscriptions)
export class AddFirstBookItemSubscriber {
  constructor(private readonly useCases: UseCases) {}

  addFirstBookItem(payload: BookInfoCreatedEvent["payload"]): Promise<void> {
    return this.useCases.execute(
      run(AddBookItem, { bookItem: { bookId: payload.id } }),
    );
  }
}
injectable(AddFirstBookItemSubscriber, [UseCases]);
