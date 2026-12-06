import { PageRequest } from "@app/models/utils/pageRequest.entity";
import { pageQuery } from "@app/shared/utils/pageRequest.utility";
import { coverTypes, maxCoverBytes, type BookInfo } from "@library/contracts";

// The API's shapes and values, under the names the screens use
export { BookItemStatus, coverPath, coverTypes } from "@library/contracts";
export type BookEntity = BookInfo;

export interface BookQuery {
  name?: string;
  // The day picked in the date filter, at local midnight
  createdAt?: Date | null;
}

// The orders the books' list takes; another column keeps the API's
const sortable = ["name", "createdAt"] as const;
const isSortable = (by: unknown): by is (typeof sortable)[number] =>
  sortable.some((column) => column === by);

/** A page of the books' list as the API's query string takes it: the name
 * searched (trimmed), the picked day in the user's time zone as an instant
 * range, and the order when the API sorts by that column. */
export const bookListQuery = (req?: PageRequest<BookEntity, BookQuery>) => {
  const day = req?.query?.createdAt;
  const start =
    day && new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = start && new Date(start);
  end?.setDate(end.getDate() + 1);
  const by = req?.sort?.property;
  return {
    ...pageQuery(req),
    ...(req?.sort && isSortable(by) && { sortBy: by, order: req.sort.order }),
    name: req?.query?.name?.trim(),
    createdFrom: start,
    createdBefore: end,
  };
};

/** Shown for a book without a cover, or while it loads. */
export const noCoverImage = "images/no-image.png";

/** What the API would refuse in a picked cover (its type as the browser
 * names it, which the API checks again from the bytes), or none. */
export const coverProblem = (file: File): "type" | "size" | null => {
  if (!coverTypes.some((type) => type === file.type)) return "type";
  return file.size > maxCoverBytes ? "size" : null;
};
