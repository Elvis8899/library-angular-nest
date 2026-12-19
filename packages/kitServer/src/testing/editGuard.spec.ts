import { describe, expect, it } from "vitest";
import { z } from "zod";
import { executeTask } from "../application/executeTask.js";
import { E, FPF, O, TE } from "../application/monads.js";
import {
  changedMeanwhileError,
  domainError,
  DomainErrorKindEnum,
} from "../domain/domain.errors.js";
import { editGuard } from "../domain/editGuard.js";
import { editGuardCases, savedAsReadProblems } from "./editGuard.js";

class BookEdited extends changedMeanwhileError("book.edited", "Mudou.") {}
class BookMoved extends changedMeanwhileError("book.moved", "Mudou.") {}
class BookGone extends domainError(
  DomainErrorKindEnum.NotFound,
  "book.notFound",
  "Não existe.",
) {}

const { editedForm, ifAsRead } = editGuard({ changed: () => new BookEdited() });
const bookForm = editedForm(z.object({ title: z.string() }))<Book>({
  title: true,
});

interface Book {
  title: string;
  stock: number;
  updatedAt: Date;
}

// A book and the use case that edits it; `guarded` false, as before it had
// a guard
const library = ({ guarded = true } = {}) => {
  let book: Book = { title: "A", stock: 0, updatedAt: new Date(1000) };
  const write = (change: Partial<Book>) => {
    const updatedAt = new Date(book.updatedAt.getTime() + 1000);
    book = { ...book, ...change, updatedAt };
  };
  return {
    form: bookForm,
    stored: (): TE.TaskEither<Error, O.Option<Book>> => TE.right(O.some(book)),
    send: async (title: string, editFingerprint?: string) => {
      const after = await executeTask(
        TE.fromEither(
          (guarded ? bookForm.guard(editFingerprint, book) : FPF.identity)(
            E.right({ ...book, title }),
          ),
        ),
      );
      write(after);
    },
    mine: "B",
    theirs: "C",
    stockUp: () => {
      write({ stock: 1 });
      return Promise.resolve();
    },
    rename: () => {
      write({ title: "D" });
      return Promise.resolve();
    },
  };
};

type Cases = ReturnType<typeof editGuardCases>;
// Each case on a library of its own
const problemsOf = async (cases: () => Cases) =>
  Promise.all(cases().map((_, index) => cases()[index]?.problems()));

describe("editGuardCases", () => {
  it("Should find nothing where the guard holds", async () => {
    const cases = () => {
      const edit = library();
      return editGuardCases({ ...edit, elsewhere: edit.stockUp });
    };

    expect(cases().map(({ name }) => name)).toEqual([
      "refuse a save over someone else's change, and take it opened again",
      "never refuse a save over its own change, sent again",
      "take a save after a change of what the form doesn't edit",
    ]);
    expect(await problemsOf(cases)).toEqual([[], [], []]);
    expect(editGuardCases(library())).toHaveLength(2);
  });

  it("Should tell a save that went over someone else's change", async () => {
    expect(
      await problemsOf(() => editGuardCases(library({ guarded: false }))),
    ).toEqual([["Over someone else's change, it was saved"], []]);
  });

  it("Should tell a save refused after a change elsewhere the form does edit", async () => {
    const cases = () => {
      const edit = library();
      return editGuardCases({ ...edit, elsewhere: edit.rename });
    };

    expect((await problemsOf(cases))[2]).toEqual([
      "After a change elsewhere: it was refused with book.edited",
    ]);
  });

  it("Should tell a save of nothing the form edits", async () => {
    const cases = () => {
      const edit = library();
      return editGuardCases({ ...edit, mine: "A", elsewhere: edit.stockUp });
    };

    expect((await problemsOf(cases))[2]).toEqual([
      "After a change elsewhere: it changed nothing the form edits",
    ]);
  });

  it("Should tell a refusal sent again only when it's the guard's", async () => {
    const refusing = (refusal: Error) => () => {
      let sent = 0;
      const edit = library();
      return editGuardCases({
        ...edit,
        send: (title: string, editFingerprint?: string) =>
          ++sent > 1
            ? Promise.reject(refusal)
            : edit.send(title, editFingerprint),
      });
    };

    expect(await problemsOf(refusing(new BookEdited()))).toEqual([
      // Opened again, refused still
      ["Opened again: it was refused with book.edited"],
      ["Sent again, it was refused with book.edited"],
    ]);
    expect(await problemsOf(refusing(new Error("down")))).toEqual([
      ["Over someone else's change, it was refused with Error: down"],
      [],
    ]);
  });

  it("Should fail without a record to edit, or one that can't be read", async () => {
    const reading = (stored: () => TE.TaskEither<Error, O.Option<Book>>) =>
      problemsOf(() => editGuardCases({ ...library(), stored }));

    await expect(reading(() => TE.right(O.none))).rejects.toThrow(
      "There's no record to edit",
    );
    await expect(reading(() => TE.left(new Error("down")))).rejects.toThrow(
      "down",
    );
  });
});

describe("savedAsReadProblems", () => {
  const at = new Date(1000);
  const byDate = (save: (read: Date) => TE.TaskEither<Error, unknown>) =>
    savedAsReadProblems({
      stored: () => TE.right(O.some({ updatedAt: at })),
      save: ({ updatedAt }) => save(updatedAt),
    });

  it("Should find nothing in a save of the row only as read", async () => {
    expect(
      await byDate((read) => ifAsRead(at, read, () => TE.right(undefined))),
    ).toEqual([]);
    // By a version, refused with the module's own error
    expect(
      await savedAsReadProblems({
        stored: () => TE.right(O.some({ title: "A", version: 0 })),
        save: ({ version }) =>
          version === 0 ? TE.right(undefined) : TE.left(new BookMoved()),
      }),
    ).toEqual([]);
  });

  it("Should tell one over a row changed since", async () => {
    expect(await byDate(() => TE.right(undefined))).toEqual([
      "Over a row changed since it was read, it was saved",
    ]);
    expect(await byDate(() => TE.left(new BookGone()))).toEqual([
      "Over a row changed since it was read, it was refused with book.notFound",
    ]);
    expect(await byDate(() => TE.left(new Error("down")))).toEqual([
      "Over a row changed since it was read, it was refused with Error: down",
    ]);
  });

  it("Should tell one refused over the row as read", async () => {
    expect(await byDate(() => TE.left(new BookMoved()))).toEqual([
      "As read, it was refused with book.moved",
    ]);
  });
});
