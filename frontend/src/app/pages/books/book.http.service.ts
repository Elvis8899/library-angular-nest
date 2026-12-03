import { Injectable, inject } from "@angular/core";
import { PageRequest } from "@app/models/utils/pageRequest.entity";
import { BookEntity, BookQuery } from "@app/pages/books/book.entity";
import { pageQuery } from "@app/shared/utils/pageRequest.utility";
import { ApiService } from "@elvis8899/kit-angular";
import type { BookInfoRequest, BookItemRequest } from "@library/contracts";

// The orders the books' list takes; another column keeps the API's
const sortable = ["name", "createdAt"] as const;
const isSortable = (by: unknown): by is (typeof sortable)[number] =>
  sortable.some((column) => column === by);

@Injectable({
  providedIn: "root",
})
export class BookService {
  private readonly _api = inject(ApiService);

  getPaginatedBooks(req?: PageRequest<BookEntity, BookQuery>) {
    const day = req?.query?.createdAt;
    // The picked day in the user's time zone, as an instant range
    const start =
      day && new Date(day.getFullYear(), day.getMonth(), day.getDate());
    const end = start && new Date(start);
    end?.setDate(end.getDate() + 1);
    const by = req?.sort?.property;
    return this._api.get("bookInfos", {
      query: {
        ...pageQuery(req),
        ...(req?.sort &&
          isSortable(by) && { sortBy: by, order: req.sort.order }),
        name: req?.query?.name?.trim(),
        createdFrom: start,
        createdBefore: end,
      },
    });
  }

  addBook(book: BookInfoRequest) {
    return this._api.post("bookInfos", { body: book });
  }

  /** Uploads the book's cover, replacing the one it had. */
  changeCover(bookId: string, cover: File) {
    return this._api.put("bookInfos/:id/cover", {
      params: { id: bookId },
      upload: { file: cover },
    });
  }

  removeCover(bookId: string) {
    return this._api.delete("bookInfos/:id/cover", { params: { id: bookId } });
  }

  getBook(book: BookEntity) {
    return this._api.get("bookInfos/:id", { params: { id: book.id } });
  }

  editBook(book: BookEntity) {
    return this._api.put("bookInfos/:id", {
      params: { id: book.id },
      body: { name: book.name, price: book.price },
    });
  }

  deleteBook(book: BookEntity) {
    return this._api.delete("bookInfos/:id", { params: { id: book.id } });
  }

  addBookItem(bookItem: BookItemRequest) {
    return this._api.post("bookInfos/item", { body: bookItem });
  }

  /** Takes a copy off the shelf: the copy's id, not the book's. */
  deleteBookItem(bookItemId: string) {
    return this._api.delete("bookInfos/item/:id", {
      params: { id: bookItemId },
    });
  }
}
