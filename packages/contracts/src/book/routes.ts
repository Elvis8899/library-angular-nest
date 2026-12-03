import { PageQuery, route } from "@elvis8899/kit-routes";
import { Created } from "../common.js";
import {
  BookCoverUpload,
  BookInfo,
  BookInfoPage,
  BookInfoQuery,
  BookInfoRequest,
  BookItemRequest,
} from "./schemas.js";
import { coverTypes } from "./values.js";

const notFound = "book.notFound";
const coverChanged = ["book.coverChanged", "outra capa chegou antes"] as const;

/** The book module's routes (Lending example). */
export const bookRoutes = {
  bookInfos: route.get("bookInfos", {
    query: PageQuery.extend(BookInfoQuery.shape),
    answers: BookInfoPage,
  }),
  bookInfo: route.get("bookInfos/:id", {
    answers: BookInfo,
    errors: [notFound],
  }),
  createBookInfo: route.post("bookInfos", {
    body: BookInfoRequest,
    answers: Created,
    status: 201,
  }),
  updateBookInfo: route.put("bookInfos/:id", {
    body: BookInfoRequest,
    errors: [notFound],
  }),
  deleteBookInfo: route.delete("bookInfos/:id", { errors: [notFound] }),
  addBookItem: route.post("bookInfos/item", {
    body: BookItemRequest,
    status: 201,
    errors: [notFound],
  }),
  // The id is the book's: one of its available copies goes
  removeBookItem: route.delete("bookInfos/item/:id", {
    errors: ["book.copyNotFound", "book.noAvailableCopy"],
  }),
  bookCover: route.get("bookInfos/:id/cover", {
    content: coverTypes,
    errors: [notFound, "book.coverNotFound"],
  }),
  changeBookCover: route.put("bookInfos/:id/cover", {
    upload: BookCoverUpload,
    errors: [notFound, "book.coverType", "book.coverTooLarge", coverChanged],
  }),
  removeBookCover: route.delete("bookInfos/:id/cover", {
    errors: [notFound, "book.coverNotFound", coverChanged],
  }),
};
