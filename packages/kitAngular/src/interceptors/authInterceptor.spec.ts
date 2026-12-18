import {
  HttpClient,
  HttpStatusCode,
  provideHttpClient,
  withInterceptors,
} from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { InjectionToken } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { authInterceptor, sharedReadMs } from "./authInterceptor";

// What the app's options read, injected as an app's would be
const Session = new InjectionToken<{ token?: string; language?: string }>(
  "Session",
);

describe("authInterceptor", () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let session: { token?: string; language?: string | null };

  const setUp = (withLanguage = true) => {
    session = { token: "t1", language: "pt-BR" };
    TestBed.configureTestingModule({
      providers: [
        { provide: Session, useFactory: () => session },
        provideHttpClient(
          withInterceptors([
            authInterceptor({
              accessToken: () => TestBed.inject(Session).token,
              ...(withLanguage && {
                language: () => TestBed.inject(Session).language,
              }),
            }),
          ]),
        ),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  };

  // Answered, so it's no longer in flight for the next test
  const flushed = (url: string) => {
    const request = http.expectOne(url);
    request.flush({});
    return request;
  };

  afterEach(() => http.verify());

  it("Should send the token and the language", () => {
    setUp();
    client.get("/v1/items").subscribe();
    const { request } = flushed("/v1/items");
    expect(request.headers.get("Authorization")).toBe("Bearer t1");
    expect(
      ["Accept-Language", "Content-Language", "lang"].map((name) =>
        request.headers.get(name),
      ),
    ).toEqual(["pt", "pt", "pt"]);
  });

  it("Should send neither without them", () => {
    setUp();
    session.token = undefined;
    session.language = null;
    client.get("/v1/items").subscribe();
    const { request } = flushed("/v1/items");
    expect(request.headers.keys()).toEqual([]);
  });

  it("Should send no language without its option", () => {
    setUp(false);
    client.get("/v1/items").subscribe();
    const { request } = flushed("/v1/items");
    expect(request.headers.keys()).toEqual(["Authorization"]);
  });

  it("Should leave a noauth request as it is", () => {
    setUp();
    client.get("/v1/refresh", { headers: { noauth: "true" } }).subscribe();
    const { request } = flushed("/v1/refresh");
    expect(request.headers.has("Authorization")).toBe(false);
  });

  it("Should send a request in flight once, both callers getting its answer", () => {
    setUp();
    const answers: unknown[] = [];
    client.get("/v1/items").subscribe((body) => answers.push(body));
    client.get("/v1/items").subscribe((body) => answers.push(body));
    http.expectOne("/v1/items").flush({ ok: true });
    expect(answers).toEqual([{ ok: true }, { ok: true }]);

    // Done, the same request goes again, failing this time
    let failed = false;
    client.get("/v1/items").subscribe({ error: () => (failed = true) });
    http.expectOne("/v1/items").flush(null, {
      status: HttpStatusCode.InternalServerError,
      statusText: "Error",
    });
    expect(failed).toBe(true);
  });

  describe("a read asked for again while one is in flight", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    // Parts of a page asking for the same list: what each one got
    const ask = () => {
      const got: unknown[] = [];
      client.get("/v1/items").subscribe((body) => got.push(body));
      return got;
    };
    const inFlight = () => http.match("/v1/items");

    it("Should share it as a page opens", () => {
      setUp();
      const parts = [ask()];
      vi.advanceTimersByTime(sharedReadMs - 1);
      parts.push(ask());
      flushed("/v1/items");
      expect(parts).toEqual([[{}], [{}]]);
    });

    it("Should send one more for a reload, shared by the parts that reload together", () => {
      setUp();
      const opened = [ask(), ask()];
      const [old] = inFlight();
      // Someone else's change, heard and settled while the first is slow
      vi.advanceTimersByTime(sharedReadMs);
      const reloaded = [ask(), ask()];
      const [fresh, ...more] = inFlight();
      expect(more).toEqual([]);

      // The older one ending leaves the newer shared
      old?.flush("old");
      reloaded.push(ask());
      fresh?.flush("new");
      expect(opened).toEqual([["old"], ["old"]]);
      expect(reloaded).toEqual([["new"], ["new"], ["new"]]);
      http.verify();
    });

    it.each([
      ["answered", HttpStatusCode.Created],
      // It may have been saved before its answer was lost
      ["failed", HttpStatusCode.GatewayTimeout],
    ])("Should send another once a write %s, however soon", (_, status) => {
      setUp();
      const opened = ask();
      const [old] = inFlight();
      const reloaded: unknown[][] = [];
      // The screen reloads as its save ends
      const reload = () => reloaded.push(ask());
      client.post("/v1/orders", {}).subscribe({ next: reload, error: reload });
      http.expectOne("/v1/orders").flush({}, { status, statusText: "Done" });

      const [fresh] = inFlight();
      old?.flush("old");
      fresh?.flush("new");
      expect([opened, reloaded]).toEqual([["old"], [["new"]]]);
    });
  });

  it("Should send every write, the same or not", () => {
    setUp();
    const answers: unknown[] = [];
    client
      .post("/v1/items", { name: "Mesa" })
      .subscribe((body) => answers.push(body));
    client
      .post("/v1/items", { name: "Cadeira" })
      .subscribe((body) => answers.push(body));
    const [first, second] = http.match("/v1/items");
    expect([first?.request.body, second?.request.body]).toEqual([
      { name: "Mesa" },
      { name: "Cadeira" },
    ]);
    first?.flush({ id: "i1" });
    second?.flush({ id: "i2" });
    expect(answers).toEqual([{ id: "i1" }, { id: "i2" }]);
  });

  it("Should keep the reads in flight per injector", () => {
    setUp();
    client.get("/v1/items").subscribe();
    TestBed.resetTestingModule();
    setUp();
    // A fresh injector sends its own read; the old one's never ends
    client.get("/v1/items").subscribe();
    flushed("/v1/items");
  });
});
