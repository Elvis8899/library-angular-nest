import { bookListQuery, coverProblem } from "@app/pages/books/book.entity";
import { maxCoverBytes } from "@library/contracts";

describe("book.entity", () => {
  const file = (type: string, size = 3) =>
    new File([new Uint8Array(size)], "capa", { type });

  it("Should take a picked image the API takes, and say what it would refuse", () => {
    expect(coverProblem(file("image/png"))).toBeNull();
    expect(coverProblem(file("application/pdf"))).toBe("type");
    expect(coverProblem(file("image/jpeg", maxCoverBytes + 1))).toBe("size");
  });

  describe("bookListQuery", () => {
    it("Should ask for the page, the name searched and nothing else by default", () => {
      expect(bookListQuery()).toEqual({
        page: undefined,
        limit: undefined,
        name: undefined,
        createdFrom: undefined,
        createdBefore: undefined,
      });
      expect(
        bookListQuery({ page: 1, limit: 10, query: { name: " Dom " } }),
      ).toMatchObject({ page: 1, limit: 10, name: "Dom" });
    });

    it("Should filter by the picked day, in the local time zone, until it's cleared", () => {
      const picked = new Date(2026, 9, 13, 15, 30);

      expect(
        bookListQuery({ page: 0, limit: 10, query: { createdAt: picked } }),
      ).toMatchObject({
        createdFrom: new Date(2026, 9, 13),
        createdBefore: new Date(2026, 9, 14),
      });
      expect(
        bookListQuery({ page: 0, limit: 10, query: { createdAt: null } }),
      ).toMatchObject({ createdFrom: null, createdBefore: null });
    });

    it("Should send the order of a column the API sorts by, and leave the others' to it", () => {
      expect(
        bookListQuery({
          page: 0,
          limit: 10,
          sort: { property: "name", order: "asc" },
        }),
      ).toMatchObject({ sortBy: "name", order: "asc" });
      expect(
        bookListQuery({
          page: 0,
          limit: 10,
          sort: { property: "price", order: "asc" },
        }),
      ).not.toHaveProperty("sortBy");
    });
  });
});
