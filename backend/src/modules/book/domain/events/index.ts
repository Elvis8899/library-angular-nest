import { FPF } from "@elvis8899/kit-server";
import { BookInfoCreatedEvent } from "@modules/book/domain/events/bookInfoCreated.event";
import { BookInfoDeletedEvent } from "@modules/book/domain/events/bookInfoDeleted.event";
import { BookInfoUpdatedEvent } from "@modules/book/domain/events/bookInfoUpdated.event";
import { BookItemCreatedEvent } from "@modules/book/domain/events/bookItemCreated.event";
import { BookItemRemovedEvent } from "@modules/book/domain/events/bookItemRemoved.event";

export const AllBookInfoEvents = FPF.tuple(
  BookInfoCreatedEvent,
  BookInfoUpdatedEvent,
  BookInfoDeletedEvent,
  BookItemCreatedEvent,
  BookItemRemovedEvent,
);
