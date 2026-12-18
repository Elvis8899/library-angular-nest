/// <reference path="../testing/specRoutes.ts" />
import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import {
  createServiceFactory,
  SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { API_URL, ApiService } from "./apiService";

describe("ApiService", () => {
  let spectator: SpectatorService<ApiService>;
  let http: HttpTestingController;
  const createService = createServiceFactory({
    service: ApiService,
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });

  beforeEach(() => {
    spectator = createService();
    http = spectator.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("Should call a route by its path, with its parameters, query string and body", () => {
    const api = spectator.service;
    const answers: unknown[] = [];
    api.get("tags").subscribe((tags) => answers.push(tags));
    api
      .get("items", {
        query: {
          name: null,
          open: true,
          page: 2,
          from: new Date("2026-10-21T12:00:00.000Z"),
        },
      })
      .subscribe();
    api
      .put("items/:id", { params: { id: "a b/1" }, body: { name: "Mesa" } })
      .subscribe();
    api.post("items", { body: { name: "Cadeira" } }).subscribe();
    api
      .delete("items/:id/tags/:tag", { params: { id: "i1", tag: "novo" } })
      .subscribe((answer) => answers.push(answer));

    http.expectOne({ method: "GET", url: "/v1/tags" }).flush(["novo"]);
    const list = http.expectOne(
      (request) => request.url === "/v1/items" && request.method === "GET",
    );
    expect(list.request.params.keys()).toEqual(["open", "page", "from"]);
    expect(list.request.urlWithParams).toBe(
      "/v1/items?open=true&page=2&from=2026-10-21T12:00:00.000Z",
    );
    list.flush({ data: [], count: 0, limit: 20, page: 2 });
    const put = http.expectOne({ method: "PUT", url: "/v1/items/a%20b%2F1" });
    expect(put.request.body).toEqual({ name: "Mesa" });
    put.flush(null);
    const post = http.expectOne({ method: "POST", url: "/v1/items" });
    expect(post.request.body).toEqual({ name: "Cadeira" });
    post.flush({ id: "i2" });
    http
      .expectOne({ method: "DELETE", url: "/v1/items/i1/tags/novo" })
      .flush(null, { status: 204, statusText: "No Content" });
    expect(answers).toEqual([["novo"], null]);
  });

  it("Should take no request where the route's body may be left out", () => {
    spectator.service.post("items/renames").subscribe();
    spectator.service
      .post("items/renames", { body: { name: "Mesa" } })
      .subscribe();
    // @ts-expect-error -- this route's body is required
    const missing = () => spectator.service.post("items");

    expect(missing).toBeTypeOf("function");
    const [none, named] = http.match({
      method: "POST",
      url: "/v1/items/renames",
    });
    expect(none.request.body).toBeNull();
    expect(named.request.body).toEqual({ name: "Mesa" });
  });

  it("Should send the headers a call asks for", () => {
    spectator.service
      .post(
        "refresh",
        { body: { refreshToken: "t" } },
        { headers: { noauth: "true" } },
      )
      .subscribe();
    spectator.service.get("tags", undefined, {}).subscribe();

    const refresh = http.expectOne({ method: "POST", url: "/v1/refresh" });
    expect(refresh.request.headers.get("noauth")).toBe("true");
    expect(refresh.request.body).toEqual({ refreshToken: "t" });
    refresh.flush({ accessToken: "a" });
    http.expectOne({ method: "GET", url: "/v1/tags" }).flush([]);
  });

  it("Should upload a form, its fields before its file, and download a file's bytes", () => {
    const api = spectator.service;
    const file = new File(["png"], "mesa.png", { type: "image/png" });
    let content: Blob | undefined;
    api
      .put("items/:id/picture", {
        params: { id: "i1" },
        upload: { caption: "A mesa", file },
      })
      .subscribe();
    api
      .download("items/:id/picture", {
        params: { id: "i1" },
        query: { v: "3" },
      })
      .subscribe((blob) => (content = blob));

    const upload = http.expectOne({
      method: "PUT",
      url: "/v1/items/i1/picture",
    });
    const form = upload.request.body as FormData;
    expect([...form.keys()]).toEqual(["caption", "file"]);
    expect(form.get("caption")).toBe("A mesa");
    // FormData keeps a copy of the file
    expect(form.get("file")).toMatchObject({
      name: "mesa.png",
      type: "image/png",
    });
    upload.flush(null);
    const download = http.expectOne({
      method: "GET",
      url: "/v1/items/i1/picture?v=3",
    });
    expect(download.request.responseType).toBe("blob");
    download.flush(new Blob(["png"]));
    expect(content).toBeInstanceOf(Blob);
  });

  it("Should download the bytes a POST makes from its body", () => {
    let content: Blob | undefined;
    spectator.service
      .downloadPost(
        "items/:id/preview",
        { params: { id: "i1" }, body: { name: "Mesa" } },
        { headers: { "X-Preview": "1" } },
      )
      .subscribe((blob) => (content = blob));

    const preview = http.expectOne({
      method: "POST",
      url: "/v1/items/i1/preview",
    });
    expect(preview.request.body).toEqual({ name: "Mesa" });
    expect(preview.request.responseType).toBe("blob");
    expect(preview.request.headers.get("X-Preview")).toBe("1");
    preview.flush(new Blob(["pdf"]));
    expect(content).toBeInstanceOf(Blob);
  });

  it("Should only compile calls the routes declare", () => {
    const api = spectator.service;
    // Unsubscribed, these send nothing
    const calls = [
      // @ts-expect-error: no such route
      api.get("books"),
      // @ts-expect-error: a file's route is download's
      api.get("items/:id/picture", { params: { id: "i1" } }),
      // @ts-expect-error: the path names an id
      api.get("items/:id"),
      // @ts-expect-error: open is a boolean
      api.get("items", { query: { open: "yes" } }),
      // @ts-expect-error: the body is the route's
      api.post("items", { body: { title: "Mesa" } }),
      // @ts-expect-error: a JSON route isn't download's
      api.download("items/:id", { params: { id: "i1" } }),
      // @ts-expect-error: a POST's file is downloadPost's
      api.download("items/:id/preview", { params: { id: "i1" } }),
      // @ts-expect-error: a file's POST route isn't post's
      api.post("items/:id/preview", {
        params: { id: "i1" },
        body: { name: "Mesa" },
      }),
      api.downloadPost("items/:id/preview", {
        params: { id: "i1" },
        // @ts-expect-error: the body is the route's
        body: { title: "Mesa" },
      }),
    ];
    expect(calls).toHaveLength(9);
  });
});

describe("ApiService at another URL", () => {
  const createService = createServiceFactory({
    service: ApiService,
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: "https://api.example.com/v2/" },
    ],
  });

  it("Should call the routes under it", () => {
    const spectator = createService();
    const http = spectator.inject(HttpTestingController);
    spectator.service.get("tags").subscribe();
    http.expectOne("https://api.example.com/v2/tags").flush([]);
    http.verify();
  });
});
