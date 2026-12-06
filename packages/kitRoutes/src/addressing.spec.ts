import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import type {
  CallRequestOf,
  ContentPathOf,
  IsContent,
  PathOf,
  RouteAt,
} from "./addressing.js";
import type { ApiRoutesOf } from "./routes.js";
import { route } from "./routes.js";

// A client's file, as it holds one
interface Upload {
  name: string;
}

// A small API: JSON routes, a cover's bytes (GET) and a preview's (POST),
// and an upload
const Book = z.object({ id: z.string(), title: z.string() });
const tables = {
  book: {
    books: route.get("books", { answers: [Book] }),
    book: route.get("books/:id", { answers: Book, errors: ["book.notFound"] }),
    addBook: route.post("books", { body: Book.omit({ id: true }) }),
    removeBook: route.delete("books/:id", { status: 204 }),
    cover: route.get("books/:id/cover", { content: ["image/png"] }),
    preview: route.post("books/preview", {
      body: Book,
      content: ["application/pdf"],
    }),
    changeCover: route.put("books/:id/cover", {
      upload: z.object({ note: z.string(), file: z.unknown() }),
    }),
  },
};
type Routes = ApiRoutesOf<typeof tables>;

describe("Route addressing", () => {
  it("Should give the paths of a method, those answering a file's bytes apart", () => {
    expectTypeOf<PathOf<"GET", Routes>>().toEqualTypeOf<
      "books" | "books/:id"
    >();
    expectTypeOf<PathOf<"GET", Routes, true>>().toEqualTypeOf<
      "books" | "books/:id" | "books/:id/cover"
    >();
    expectTypeOf<PathOf<"POST", Routes>>().toEqualTypeOf<"books">();
    expectTypeOf<
      ContentPathOf<"GET", Routes>
    >().toEqualTypeOf<"books/:id/cover">();
    expectTypeOf<
      ContentPathOf<"POST", Routes>
    >().toEqualTypeOf<"books/preview">();
    expectTypeOf<ContentPathOf<"DELETE", Routes>>().toBeNever();
    expectTypeOf<
      IsContent<Routes["GET books/:id/cover"]>
    >().toEqualTypeOf<true>();
    expectTypeOf<IsContent<Routes["GET books"]>>().toEqualTypeOf<false>();
  });

  it("Should find the route a method and path name", () => {
    expectTypeOf<RouteAt<"GET", "books/:id", Routes>>().toEqualTypeOf<
      typeof tables.book.book
    >();
    expectTypeOf<RouteAt<"DELETE", "books/:id", Routes>>().toEqualTypeOf<
      typeof tables.book.removeBook
    >();
    // Types only: the module exports no value
    expect(tables.book.book.path).toBe("books/:id");
  });

  it("Should put an upload's file, as the client holds one, beside its fields", () => {
    expectTypeOf<
      CallRequestOf<Routes["PUT books/:id/cover"], Upload>
    >().toEqualTypeOf<
      { params: { id: string } } & {
        upload: { note: string } & { file: Upload };
      }
    >();
    expectTypeOf<CallRequestOf<Routes["POST books"], Upload>>().toEqualTypeOf<{
      body: { title: string };
    }>();
  });
});
