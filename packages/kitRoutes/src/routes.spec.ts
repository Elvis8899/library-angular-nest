import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { optionalParam, page, PageQuery, Timestamp } from "./common.js";
import { contract } from "./registry.js";
import type {
  ApiRoutesOf,
  Binary,
  PathParams,
  RouteAnswer,
  RouteCall,
  RouteErrorCode,
  RouteRequest,
  RouteSent,
} from "./routes.js";
import { oneOf, route } from "./routes.js";

// A small API's contracts and its two modules' route tables
const bookKinds = ["novel", "poetry"] as const;
const BookRequest = contract(z.object({ title: z.string() }), {
  id: "BookRequest",
});
const BookResponse = contract(
  z.object({ id: z.string(), title: z.string(), addedAt: Timestamp }),
  { id: "BookResponse" },
);
const MagazineRequest = z.object({ issue: z.number() });
const BookQuery = PageQuery.extend({
  available: optionalParam(z.stringbool()),
});
const CoverUpload = z.object({ bookId: z.string(), file: z.unknown() });

const bookRoutes = {
  books: route.get("books", {
    query: BookQuery,
    answers: page(BookResponse),
  }),
  allBooks: route.get("books/all", { answers: [BookResponse] }),
  addBook: route.post("books", {
    body: BookRequest,
    answers: BookResponse,
    status: 201,
    errors: ["book.titleTaken"],
  }),
  updateBook: route.put("books/:id", {
    body: BookRequest,
    errors: ["book.notFound", ["book.titleTaken", "details.bookId"]],
  }),
  removeCopy: route.delete("books/:kind/:id/copies/:copyId", {
    params: { kind: bookKinds },
    status: 204,
  }),
  saveItem: route.put("items/:kind", {
    params: { kind: bookKinds },
    body: oneOf(BookRequest, MagazineRequest),
    answers: oneOf(BookResponse, MagazineRequest),
  }),
  uploadCover: route.post("covers", { upload: CoverUpload }),
  cover: route.get("covers/:id", { content: ["image/png", "image/jpeg"] }),
};
const userRoutes = {
  me: route.get("me", { answers: z.object({ name: z.string() }) }),
};
type Routes = ApiRoutesOf<{ book: typeof bookRoutes; user: typeof userRoutes }>;

describe("route", () => {
  it("Should let a call leave out a body its contract does", () => {
    const maybe = route.put("maybe", { body: BookRequest.optional() });
    const filled = route.put("filled", {
      body: BookRequest.prefault({ title: "same" }),
    });
    type Book = { title: string } | undefined;
    expectTypeOf<RouteRequest<typeof maybe>>().toEqualTypeOf<{ body?: Book }>();
    expectTypeOf<RouteRequest<typeof filled>>().toEqualTypeOf<{
      body?: Book;
    }>();
    // The server's binding has the key, its value maybe undefined
    expectTypeOf<RouteCall<typeof maybe>>().toEqualTypeOf<{ body: Book }>();
  });

  it("Should keep each method's route with its path and what travels on it", () => {
    expect(route.get("a", {})).toEqual({ method: "GET", path: "a", spec: {} });
    expect(route.post("a", { status: 201 })).toEqual({
      method: "POST",
      path: "a",
      spec: { status: 201 },
    });
    expect(route.put("a/:id", {}).method).toBe("PUT");
    expect(route.delete("a/:id", {}).method).toBe("DELETE");
    expect(oneOf(BookRequest, MagazineRequest)).toEqual({
      oneOf: [BookRequest, MagazineRequest],
    });
  });

  it("Should give the codes a route's errors list, its notes aside", () => {
    expect(bookRoutes.updateBook.spec.errors).toEqual([
      "book.notFound",
      ["book.titleTaken", "details.bookId"],
    ]);
    expectTypeOf<RouteErrorCode<typeof bookRoutes.updateBook>>().toEqualTypeOf<
      "book.notFound" | "book.titleTaken"
    >();
    // A save that edits or creates: either route's
    expectTypeOf<
      RouteErrorCode<Routes["PUT books/:id"] | Routes["POST books"]>
    >().toEqualTypeOf<"book.notFound" | "book.titleTaken">();
    expectTypeOf<RouteErrorCode<Routes["GET books"]>>().toBeNever();
  });

  it("Should type a path's parameters", () => {
    expectTypeOf<PathParams<"a/:id/b/:itemId">>().toEqualTypeOf<{
      id: string;
      itemId: string;
    }>();
    expectTypeOf<PathParams<"a">>().toEqualTypeOf<{}>();
  });

  it("Should type a call and its answer from the route", () => {
    type Update = typeof bookRoutes.updateBook;
    expectTypeOf<RouteRequest<Update>>().toEqualTypeOf<{
      params: { id: string };
      body: { title: string };
    }>();
    expectTypeOf<RouteCall<Update>>().toEqualTypeOf<{
      params: { id: string };
      body: { title: string };
    }>();
    expectTypeOf<RouteAnswer<Update>>().toEqualTypeOf<void>();

    // The client's answer has the wire's dates, the server's its Dates
    type Add = Routes["POST books"];
    expectTypeOf<Add>().toEqualTypeOf<typeof bookRoutes.addBook>();
    expectTypeOf<RouteAnswer<Add>>().toEqualTypeOf<{
      id: string;
      title: string;
      addedAt: string;
    }>();
    expectTypeOf<RouteSent<Add>>().toEqualTypeOf<{
      id: string;
      title: string;
      addedAt: Date;
    }>();

    // A list
    expectTypeOf<RouteAnswer<Routes["GET books/all"]>>().toEqualTypeOf<
      { id: string; title: string; addedAt: string }[]
    >();
    expectTypeOf<RouteSent<Routes["GET books/all"]>>().toEqualTypeOf<
      { id: string; title: string; addedAt: Date }[]
    >();
    expectTypeOf<RouteAnswer<Routes["GET me"]>>().toEqualTypeOf<{
      name: string;
    }>();
  });

  it("Should type a query string as the client sends it and the server receives it", () => {
    type List = Routes["GET books"];
    expectTypeOf<RouteRequest<List>>().toEqualTypeOf<{
      query?: { page?: number; limit?: number; available?: boolean };
    }>();
    expectTypeOf<RouteCall<List>>().toEqualTypeOf<{
      query: { page?: string; limit?: string; available?: string };
    }>();
    expectTypeOf<RouteAnswer<List>["data"]>().toEqualTypeOf<
      { id: string; title: string; addedAt: string }[]
    >();
  });

  it("Should type a parameter's values on the client's side only", () => {
    type Remove = Routes["DELETE books/:kind/:id/copies/:copyId"];
    expectTypeOf<RouteRequest<Remove>>().toEqualTypeOf<{
      params: { kind: "novel" | "poetry"; id: string; copyId: string };
    }>();
    // The server gets whatever the URL holds
    expectTypeOf<RouteCall<Remove>>().toEqualTypeOf<{
      params: { kind: string; id: string; copyId: string };
    }>();
    expectTypeOf<RouteAnswer<Remove>>().toEqualTypeOf<void>();
  });

  it("Should type either body and either answer", () => {
    type Save = Routes["PUT items/:kind"];
    expectTypeOf<RouteRequest<Save>["body"]>().toEqualTypeOf<
      { title: string } | { issue: number }
    >();
    expectTypeOf<RouteAnswer<Save>>().toEqualTypeOf<
      { id: string; title: string; addedAt: string } | { issue: number }
    >();
    expectTypeOf<RouteSent<Save>>().toEqualTypeOf<
      { id: string; title: string; addedAt: Date } | { issue: number }
    >();
  });

  it("Should type an upload's fields and a file's bytes", () => {
    // The form's fields, the file being the client's own
    expectTypeOf<RouteRequest<Routes["POST covers"]>>().toEqualTypeOf<{
      upload: { bookId: string };
    }>();
    expectTypeOf<
      RouteAnswer<Routes["GET covers/:id"]>
    >().toEqualTypeOf<Binary>();
  });
});
