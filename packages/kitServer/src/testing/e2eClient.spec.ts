import { oneOf, route, Timestamp } from "@elvis8899/kit-routes";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  e2eClient,
  type E2eAgent,
  type E2eAnswer,
  type E2eCall,
  type FileAnswer,
  type Refusal,
} from "./e2eClient.js";

const Book = z.object({
  id: z.string(),
  title: z.string(),
  addedAt: Timestamp,
});
const Magazine = z.object({ id: z.string(), issue: z.number() });
const tables = {
  book: {
    books: route.get("books", {
      query: z.object({
        title: z.string().optional(),
        since: Timestamp.optional(),
        limit: z.coerce.number().optional(),
      }),
      answers: [Book],
    }),
    book: route.get("books/:id", { answers: Book, errors: ["book.notFound"] }),
    item: route.get("items/:id", { answers: oneOf(Book, Magazine) }),
    addBook: route.post("books", {
      body: z.object({ title: z.string() }),
      answers: Book,
      status: 201,
      errors: ["book.titleTaken"],
    }),
    touchBook: route.put("books/:id", {
      body: z.object({ title: z.string() }).prefault({ title: "same" }),
    }),
    removeBook: route.delete("books/:id", {
      status: 204,
      errors: ["book.notFound"],
    }),
    cover: route.get("books/:id/cover", {
      content: ["image/png"],
      errors: ["book.coverNotFound"],
    }),
    preview: route.post("books/preview", {
      body: z.object({ title: z.string() }),
      content: ["application/pdf"],
    }),
    changeCover: route.put("books/:id/cover", {
      upload: z.object({
        note: z.string(),
        copies: z.number(),
        file: z.unknown(),
      }),
    }),
  },
};

// What a call was built with, as the agent saw it
interface Built {
  method: string;
  url: string;
  headers: Record<string, string>;
  query: Record<string, string>;
  body?: string | object;
  fields: [string, string][];
  files: [string, Buffer, string][];
  responseType?: string;
}

// An agent that keeps what each call was built with and answers what the
// spec gives
const fakeAgent = (answer: (built: Built) => Partial<E2eAnswer>) => {
  const calls: Built[] = [];
  const callTo =
    (method: string) =>
    (url: string): E2eCall => {
      const built: Built = {
        method,
        url,
        headers: {},
        query: {},
        body: undefined,
        fields: [],
        files: [],
      };
      calls.push(built);
      const call: E2eCall = {
        set: (headers) => (Object.assign(built.headers, headers), call),
        query: (query) => (Object.assign(built.query, query), call),
        send: (body) => ((built.body = body), call),
        field: (name, value) => (built.fields.push([name, value]), call),
        attach: (field, file, filename) => (
          built.files.push([field, file, filename]),
          call
        ),
        responseType: (type) => ((built.responseType = type), call),
        then: (onAnswer, onError) =>
          Promise.resolve({
            status: 200,
            body: undefined,
            headers: {},
            ...answer(built),
          }).then(onAnswer, onError),
      };
      return call;
    };
  const agent: E2eAgent = {
    get: callTo("GET"),
    post: callTo("POST"),
    put: callTo("PUT"),
    delete: callTo("DELETE"),
  };
  return { calls, http: () => agent };
};

const book = {
  id: "b1",
  title: "Dom Casmurro",
  addedAt: "2026-10-21T12:00:00.000Z",
};

describe("e2eClient", () => {
  it("Should call a route at its path, with its parameters and query string, and read its answer with its contract", async () => {
    const { calls, http } = fakeAgent(({ url }) => ({
      body: url.endsWith("/books") ? [book] : book,
    }));
    const { api } = e2eClient(tables, http, { prefix: "/v1/" });

    const one = await api.get("books/:id", { params: { id: "a b/c" } });
    const list = await api.get("books", {
      query: {
        title: "",
        since: new Date("2026-10-20T00:00:00Z"),
        limit: 5,
      },
    });

    expect(one).toEqual({ ...book, addedAt: new Date(book.addedAt) });
    expect(list).toEqual([one]);
    expect(
      calls.map(({ method, url, query }) => ({ method, url, query })),
    ).toEqual([
      { method: "GET", url: "/v1/books/a%20b%2Fc", query: {} },
      {
        method: "GET",
        url: "/v1/books",
        query: { since: "2026-10-20T00:00:00.000Z", limit: "5" },
      },
    ]);
    expectTypeOf(one).toEqualTypeOf<z.output<typeof Book>>();
    expectTypeOf(list).toEqualTypeOf<z.output<typeof Book>[]>();
  });

  it("Should send a body, expect the route's status and answer nothing where the route answers nothing", async () => {
    const { calls, http } = fakeAgent(({ method }) =>
      method === "POST"
        ? { status: 201, body: book }
        : { status: method === "DELETE" ? 204 : 200 },
    );
    const { api } = e2eClient(tables, http);

    const added = await api.post("books", { body: { title: "Dom Casmurro" } });
    const touched = await api.put("books/:id", { params: { id: "b1" } });
    const removed = await api.delete(
      "books/:id",
      {
        params: { id: "b1" },
      },
      { headers: { Authorization: "Bearer x" } },
    );

    expect(added.id).toBe("b1");
    expect([touched, removed]).toEqual([undefined, undefined]);
    expect(calls).toMatchObject([
      { url: "/books", body: { title: "Dom Casmurro" } },
      { url: "/books/b1", body: undefined },
      { url: "/books/b1", headers: { Authorization: "Bearer x" } },
    ]);
  });

  it("Should read a oneOf answer with either contract", async () => {
    const magazine = { id: "m1", issue: 3 };
    const { http } = fakeAgent(() => ({ body: magazine }));

    expect(
      await e2eClient(tables, http).api.get("items/:id", {
        params: { id: "m1" },
      }),
    ).toEqual(magazine);
  });

  it("Should fail a call answering another status, or an answer its contract refuses", async () => {
    const { http } = fakeAgent(({ method }) =>
      method === "GET"
        ? { body: { id: 1 } }
        : { status: 409, body: { code: "book.titleTaken" } },
    );
    const { api } = e2eClient(tables, http, { prefix: "/v1" });

    await expect(api.post("books", { body: { title: "x" } })).rejects.toThrow(
      'POST /v1/books answered 409, not 201: {"code":"book.titleTaken"}',
    );
    await expect(api.get("books/:id", { params: { id: "1" } })).rejects.toThrow(
      z.ZodError,
    );
  });

  it("Should fail an answer with a field its contract doesn't have, naming the route and the field", async () => {
    const { http } = fakeAgent(({ url }) =>
      url === "/books"
        ? { body: [book, { ...book, owner: { password: "x" } }] }
        : { body: { ...book, password: "x" } },
    );
    const { api } = e2eClient(tables, http);

    await expect(
      api.get("books/:id", { params: { id: "b1" } }),
    ).rejects.toThrow(
      "GET books/:id answers fields its contract doesn't have: password",
    );
    await expect(api.get("books")).rejects.toThrow(
      "GET books answers fields its contract doesn't have: [].owner",
    );
  });

  it("Should tell onExtraFields instead, the call going on", async () => {
    const { http } = fakeAgent(() => ({ body: { ...book, password: "x" } }));
    const found: string[] = [];
    const { api } = e2eClient(tables, http, {
      onExtraFields: (extra) => found.push(extra),
    });

    const answer = await api.get("books/:id", { params: { id: "b1" } });

    expect(answer).toEqual({ ...book, addedAt: new Date(book.addedAt) });
    expect(found).toEqual([
      "GET books/:id answers fields its contract doesn't have: password",
    ]);
  });

  it("Should fail a route the tables don't have", async () => {
    const { http } = fakeAgent(() => ({}));
    const { api } = e2eClient(tables, http);

    await expect(
      api.get(
        // A path no route has, past the types
        "nowhere" as "books",
      ),
    ).rejects.toThrow("No route GET nowhere");
  });

  it("Should leave a parameter the call lacks empty", async () => {
    const { calls, http } = fakeAgent(() => ({ body: book }));

    await e2eClient(tables, http).api.get(
      "books/:id",
      // Its parameters left out, past the types
      {} as { params: { id: string } },
    );

    expect(calls[0]?.url).toBe("/books/");
  });

  it("Should send an upload as a form: its fields, then its file", async () => {
    const { calls, http } = fakeAgent(() => ({}));
    const bytes = Buffer.from("png");

    await e2eClient(tables, http).api.put("books/:id/cover", {
      params: { id: "b1" },
      upload: { note: "nova", copies: 2, file: { name: "capa.png", bytes } },
    });

    expect(calls[0]).toMatchObject({
      url: "/books/b1/cover",
      body: undefined,
      fields: [
        ["note", "nova"],
        ["copies", "2"],
      ],
      files: [["file", bytes, "capa.png"]],
    });
  });

  it("Should answer a refusal's status, code and details, the code typed by its route", async () => {
    const { http } = fakeAgent(({ method }) =>
      method === "DELETE"
        ? {
            status: 404,
            body: {
              statusCode: 404,
              message: "Não encontrado",
              code: "book.notFound",
              details: { id: "b1" },
            },
          }
        : { status: 403, body: { statusCode: 403, message: "Forbidden" } },
    );
    const { refusal } = e2eClient(tables, http);

    const notFound = await refusal.delete("books/:id", {
      params: { id: "b1" },
    });
    const forbidden = await refusal.get("books/:id/cover", {
      params: { id: "b1" },
    });

    expect(notFound).toEqual({
      status: 404,
      code: "book.notFound",
      details: { id: "b1" },
    });
    expect(forbidden).toEqual({ status: 403 });
    expectTypeOf(notFound).toEqualTypeOf<Refusal<"book.notFound">>();
    expectTypeOf(forbidden).toEqualTypeOf<Refusal<"book.coverNotFound">>();
    expectTypeOf(
      await refusal.post("books", { body: { title: "x" } }),
    ).toEqualTypeOf<Refusal<"book.titleTaken">>();
    expectTypeOf(
      await refusal.put("books/:id", { params: { id: "b1" } }),
    ).toEqualTypeOf<Refusal<never>>();
  });

  it("Should fail a refusal the API didn't refuse", async () => {
    const { http } = fakeAgent(() => ({ status: 201 }));

    await expect(
      e2eClient(tables, http).refusal.post("books", { body: { title: "x" } }),
    ).rejects.toThrow("POST /books answered 201, not a refusal");
  });

  it("Should download a file's bytes with what its headers say they are, by GET or POST", async () => {
    const bytes = Buffer.from("%PDF");
    const { calls, http } = fakeAgent(({ method }) => ({
      body: bytes,
      headers:
        method === "GET"
          ? { "content-type": "image/png" }
          : {
              "content-type": "application/pdf",
              "content-disposition": 'inline; filename="previa.pdf"',
            },
    }));
    const { api } = e2eClient(tables, http);

    const cover = await api.download("books/:id/cover", {
      params: { id: "b1" },
    });
    const preview = await api.downloadPost("books/preview", {
      body: { title: "x" },
    });

    expect(cover).toEqual({ type: "image/png", bytes });
    expect(preview).toEqual({
      type: "application/pdf",
      disposition: 'inline; filename="previa.pdf"',
      bytes,
    });
    expect(calls.map(({ responseType }) => responseType)).toEqual([
      "blob",
      "blob",
    ]);
    expectTypeOf(cover).toEqualTypeOf<FileAnswer>();
  });

  it("Should fail a download that answers no file", async () => {
    const { http } = fakeAgent(({ url }) =>
      url.endsWith("b1/cover")
        ? { status: 404, body: { code: "book.coverNotFound" } }
        : { body: "not bytes" },
    );
    const { api } = e2eClient(tables, http);

    await expect(
      api.download("books/:id/cover", { params: { id: "b1" } }),
    ).rejects.toThrow("GET /books/b1/cover answered 404, not 200 with a file");
    await expect(
      api.download("books/:id/cover", { params: { id: "b2" } }),
    ).rejects.toThrow(
      "GET /books/b2/cover answered 200, not 200 with a file: not bytes",
    );
  });

  it("Should type each call by its route", () => {
    const { api } = e2eClient(tables, fakeAgent(() => ({})).http);

    // Never run: the calls below only compile, or don't
    const calls = () => [
      // @ts-expect-error a route's parameters are its own
      api.get("books/:id", { params: { bookId: "b1" } }),
      // @ts-expect-error a body the route takes
      api.post("books", { body: { name: "x" } }),
      // @ts-expect-error a file route is downloaded
      api.get("books/:id/cover", { params: { id: "b1" } }),
      // @ts-expect-error a JSON route isn't downloaded
      api.download("books/:id", { params: { id: "b1" } }),
      // @ts-expect-error nor by POST
      api.downloadPost("books/:id/cover", { params: { id: "b1" } }),
      // A route that needs nothing takes no request
      api.get("books"),
    ];
    expect(calls).toBeTypeOf("function");
  });
});
