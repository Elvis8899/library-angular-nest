import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { E, FPF, TE } from "../application/monads.js";
import { changedMeanwhileError } from "./domain.errors.js";
import { editGuard, inOrder, type EditedForm } from "./editGuard.js";

class BookEdited extends changedMeanwhileError(
  "book.edited",
  "Alguém mudou o livro.",
) {}
const changed = () => new BookEdited();
const guard = editGuard({ changed });

interface Line {
  id: string;
  qty?: number;
  note?: string | null;
}
interface Book {
  title?: string;
  price?: unknown;
  day?: unknown;
  note?: string | null;
  tags?: readonly unknown[];
  lines?: readonly (Line | string)[];
  shelf?: object;
  open?: boolean;
  stock?: number;
}

const any = z.unknown();
const bookForm = guard.editedForm(
  z.object({
    title: any,
    price: any,
    day: any,
    note: any,
    tags: any,
    lines: any,
    confirm: any,
    shelf: any,
    open: any,
  }),
)<Book | null>({
  title: true,
  price: true,
  day: true,
  note: true,
  tags: true,
  lines: (book) => book?.lines && inOrder(book.lines),
  confirm: null,
  shelf: true,
  open: true,
});

const decimal = (value: number) => ({ toNumber: () => value });

const book: Book = {
  title: "Dom Casmurro",
  price: decimal(19.9),
  day: new Date("2026-12-01"),
  note: null,
  tags: ["b", "a", 'x"y', "ção"],
  lines: [
    { id: "2", qty: 1.5, note: null },
    { id: "1", qty: 0 },
  ],
  shelf: { room: "Sala 1", row: 3, limits: [10, 9, 2] },
  open: false,
  stock: 3,
};

describe("An edit form's fingerprint", () => {
  // Made by the code the guard came from: open tabs hold them across the
  // upgrade, and across any later one. Never change these to pass
  it.each<[string, Book | null, string]>([
    ["a record", book, "xarJw78lXdaxnnQV"],
    ["an empty one", {}, "T1PNoYwrqgwDVLtf"],
    ["none", null, "T1PNoYwrqgwDVLtf"],
    [
      "blank and empty values",
      {
        ...book,
        title: "",
        tags: [],
        lines: [],
        shelf: {},
        price: 1e21,
        open: true,
      },
      "KB_Lxs1TCkXkkOlE",
    ],
    [
      "lists of anything",
      { tags: [null, 1, "1", [2, 1]], lines: ["z", "a"] },
      "5fglFLuigVHxJdiy",
    ],
  ])("Should be what it has always been for %s", (_, stored, fingerprint) => {
    expect(bookForm.fingerprint(stored)).toBe(fingerprint);
  });

  it.each<[string, Book]>([
    ["a list in another order", { tags: ["a", 'x"y', "ção", "b"] }],
    ["a missing field for a null one", { note: undefined }],
    ["a Decimal for its number", { price: 19.9 }],
    ["a Date for its ISO string", { day: "2026-12-01T00:00:00.000Z" }],
    ["a field the form doesn't edit", { stock: 9 }],
  ])("Should stay with %s", (_, change) => {
    expect(bookForm.fingerprint({ ...book, ...change })).toBe(
      bookForm.fingerprint(book),
    );
  });

  it.each<[string, Book]>([
    ["a text", { title: "Quincas Borba" }],
    ["a number", { price: 20 }],
    ["a day", { day: new Date("2026-12-02") }],
    ["a note written", { note: "x" }],
    ["one more in a list", { tags: ["a", "b", 'x"y', "ção", "c"] }],
    [
      "a line moved, in a list the form orders",
      { lines: [...(book.lines ?? [])].reverse() },
    ],
  ])("Should change with %s", (_, change) => {
    expect(bookForm.fingerprint({ ...book, ...change })).not.toBe(
      bookForm.fingerprint(book),
    );
  });
});

describe("An edit form's guard", () => {
  const opened = bookForm.fingerprint(book);
  const theirs = { ...book, title: "Quincas Borba" };
  const mine = { ...book, price: 25 };
  const failed = E.left(new Error("not now"));

  it("Should let through what the edit answered, over the fields it opened with", () => {
    expect(bookForm.guard(opened, book)(E.right(mine))).toEqual(E.right(mine));
    expect(bookForm.guard(opened, book)(failed)).toBe(failed);
  });

  it("Should refuse over another change, whatever else the edit met", () => {
    for (const edited of [E.right(mine), failed])
      expect(bookForm.guard(opened, theirs)(edited)).toEqual(
        E.left(expect.any(BookEdited)),
      );
  });

  it("Should let through a save sent again", () => {
    expect(bookForm.guard(opened, mine)(E.right(mine))).toEqual(E.right(mine));
  });

  it("Should find the record in an outcome that holds more", () => {
    const change = { before: book, after: mine };
    const afterOf = ({ after }: typeof change) => after;
    const edited = bookForm.guard(opened, mine, afterOf)(E.right(change));

    expect(edited).toEqual(E.right(change));
    expectTypeOf(edited).toEqualTypeOf<E.Either<Error, typeof change>>();
    expect(bookForm.guard(opened, theirs, afterOf)(E.right(change))).toEqual(
      E.left(expect.any(BookEdited)),
    );
  });

  it("Should take a save without a fingerprint only over no record, or an empty one", () => {
    for (const before of [null, { stock: 3 }])
      expect(bookForm.guard(undefined, before)(E.right(mine))).toEqual(
        E.right(mine),
      );
    expect(bookForm.guard(undefined, book)(E.right(mine))).toEqual(
      E.left(expect.any(BookEdited)),
    );
  });

  it("Should take any save without one while the app accepts it", () => {
    const { editedForm } = editGuard({ changed, acceptMissing: true });
    const form = editedForm(z.object({ title: any }))<Book>({ title: true });

    expect(form.guard(undefined, theirs)(E.right(mine))).toEqual(E.right(mine));
    expect(E.isLeft(form.guard("old", theirs)(E.right(mine)))).toBe(true);
  });
});

describe("An edit form's declaration", () => {
  const Request = z.object({ title: z.string(), note: z.string() });

  it("Should cover its request, or not compile nor load", () => {
    const declare = guard.editedForm(Request)<Book>;
    const partial = { title: true } as const;

    // @ts-expect-error -- `note` left out
    expect(() => declare(partial)).toThrow(
      "An edit form off its request: note isn't covered",
    );
    expect(() =>
      declare(FPF.unsafeCoerce({ title: true, note: true, stock: true })),
    ).toThrow("An edit form off its request: stock isn't the request's");
    // @ts-expect-error -- the record has no `summary`, so true can't read it
    guard.editedForm(z.object({ summary: any }))<Book>({ summary: true });
  });

  it("Should cover every field of a form that sends one of several requests", () => {
    const form = guard.editedForm(
      Request,
      z.object({ title: z.string(), tags: z.array(z.string()) }),
    )<Book>({ title: true, note: true, tags: true });

    expectTypeOf(form).toEqualTypeOf<EditedForm<Book>>();
    expect(form.fingerprint({ tags: ["a"] })).not.toBe(form.fingerprint({}));
  });
});

describe("A write of a row only as it was read", () => {
  const read = new Date("2026-10-01T10:00:00Z");
  const save = () => TE.right("saved");

  it("Should stop the transaction when the row moved on", async () => {
    const take = vi.fn((_: Date) => Promise.resolve({ count: 0 }));

    await expect(guard.takeAsRead(read, take)).rejects.toThrow(BookEdited);
    expect(take).toHaveBeenCalledExactlyOnceWith(read);
  });

  it("Should go on with the row taken, a version 0 too, or with none read", async () => {
    const take = vi.fn((_: number) => Promise.resolve({ count: 1 }));

    await guard.takeAsRead(0, take);
    expect(take).toHaveBeenCalledExactlyOnceWith(0);
    await guard.takeAsRead(undefined, take);
    expect(take).toHaveBeenCalledTimes(1);
  });

  it("Should let one of two saves at the same moment through", async () => {
    // A row lock as the database's: each conditional write whole
    let held = read;
    const write = (at: Date) => (updatedAt: Date) => {
      const count = held.getTime() === updatedAt.getTime() ? 1 : 0;
      if (count === 1) held = at;
      return Promise.resolve({ count });
    };
    const settled = await Promise.allSettled([
      guard.takeAsRead(read, write(new Date("2026-10-01T11:00:00Z"))),
      guard.takeAsRead(read, write(new Date("2026-10-01T11:00:00Z"))),
    ]);

    expect(settled.map(({ status }) => status)).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });

  it.each([
    ["the same moment", new Date(read), read],
    ["the same version", 0, 0],
    ["no row, where none was read", undefined, null],
    ["any, without what was read", new Date(0), undefined],
    ["none, without what was read", undefined, undefined],
  ])("Should let a fake save over %s", async (_, held, readThen) => {
    expect(await guard.ifAsRead(held, readThen, save)()).toEqual(
      E.right("saved"),
    );
  });

  it.each([
    ["a row written since", new Date("2026-10-01T10:00:01Z"), read],
    ["another version", 1, 0],
    ["a row that's gone", undefined, read],
    ["a row there by now", read, null],
  ])("Should refuse a fake's save over %s", async (_, held, readThen) => {
    const saving = vi.fn(save);

    expect(await guard.ifAsRead(held, readThen, saving)()).toEqual(
      E.left(expect.any(BookEdited)),
    );
    expect(saving).not.toHaveBeenCalled();
  });
});
