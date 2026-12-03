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
import { authInterceptor } from "./authInterceptor";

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
});
