import {
  HttpClient,
  HttpRequest,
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
import { Observable, of, Subject, throwError } from "rxjs";
import { Logger, LogLevel } from "../utils/logger";
import {
  errorInterceptor,
  ErrorInterceptorOptions,
  readRetries,
  restartRetries,
  retryDelayMs,
} from "./errorInterceptor";

Logger.level = LogLevel.Off;

// What the app's options do, injected as an app's would be
interface Session {
  refresh: () => Observable<{ accessToken: string }> | null;
  endSession: () => void;
}
const Session = new InjectionToken<Session>("Session");

const unknown = new Error("Erro desconhecido");

describe("errorInterceptor", () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let session: {
    refresh: ReturnType<typeof vi.fn>;
    endSession: ReturnType<typeof vi.fn>;
  };
  let failures: unknown[];

  const setUp = (options: Partial<ErrorInterceptorOptions> = {}) => {
    session = { refresh: vi.fn(() => null), endSession: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: Session, useFactory: () => session },
        provideHttpClient(
          withInterceptors([
            errorInterceptor({
              refresh: () => TestBed.inject(Session).refresh(),
              endSession: () => TestBed.inject(Session).endSession(),
              unknownError: () => unknown,
              ...options,
            }),
          ]),
        ),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    failures = [];
  };

  const send = (method = "GET", url = "/v1/items") => {
    const answers: unknown[] = [];
    client.request(method, url).subscribe({
      next: (answer) => answers.push(answer),
      error: (error: unknown) => failures.push(error),
    });
    return answers;
  };

  const fail = (
    status: number,
    body: object | string | null = { message: "Falhou", code: "item.notFound" },
    url = "/v1/items",
  ) => http.expectOne(url).flush(body, { status, statusText: "Error" });

  afterEach(() => http.verify());

  it("Should pass the API's error on, or what errorOf makes of it", () => {
    setUp();
    send();
    fail(HttpStatusCode.NotFound);
    expect(failures).toEqual([{ message: "Falhou", code: "item.notFound" }]);

    TestBed.resetTestingModule();
    setUp({ errorOf: (body) => ({ ...body, message: "Translated" }) });
    send();
    fail(HttpStatusCode.Conflict);
    expect(failures).toEqual([
      { message: "Translated", code: "item.notFound" },
    ]);
    expect(session.endSession).not.toHaveBeenCalled();
  });

  it("Should give an unknown error for what isn't the API's JSON", () => {
    setUp({ retryReads: false });
    send();
    fail(HttpStatusCode.BadGateway, "<html>502</html>");
    send();
    fail(HttpStatusCode.InternalServerError, null);
    send();
    fail(HttpStatusCode.InternalServerError, { error: "no message" });
    expect(failures).toEqual([unknown, unknown, unknown]);
  });

  it("Should end the session on a guard's 403, not on a domain refusal's", () => {
    setUp();
    send("POST");
    fail(HttpStatusCode.Forbidden, {
      message: "Proibido",
      code: "user.deactivateSelf",
    });
    expect(session.endSession).not.toHaveBeenCalled();
    send("POST");
    fail(HttpStatusCode.Forbidden, { message: "Forbidden" });
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it("Should refresh on a 401 and send the request again with the new token", () => {
    setUp();
    const refreshed = new Subject<{ accessToken: string }>();
    session.refresh.mockReturnValue(refreshed);
    const answers = send("PUT");
    fail(HttpStatusCode.Unauthorized);
    refreshed.next({ accessToken: "new" });
    const again = http.expectOne("/v1/items");
    expect(again.request.headers.get("Authorization")).toBe("Bearer new");
    again.flush({ ok: true });
    expect(answers).toEqual([{ ok: true }]);
    expect(session.endSession).not.toHaveBeenCalled();
  });

  it("Should end the session when the refresh fails, or the request again gets a 401", () => {
    setUp();
    session.refresh.mockReturnValue(throwError(() => new Error("refused")));
    send("PUT");
    fail(HttpStatusCode.Unauthorized);
    expect(session.endSession).toHaveBeenCalledTimes(1);

    session.refresh.mockReturnValue(of({ accessToken: "new" }));
    send("PUT");
    fail(HttpStatusCode.Unauthorized);
    fail(HttpStatusCode.Unauthorized);
    expect(session.endSession).toHaveBeenCalledTimes(2);
    expect(failures).toHaveLength(2);
  });

  it("Should end the session on a 401 with nothing to refresh with", () => {
    setUp();
    send("PUT");
    fail(HttpStatusCode.Unauthorized);
    expect(session.refresh).toHaveBeenCalledTimes(1);
    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it("Should leave a refused login or refresh to its caller", () => {
    setUp();
    send("POST", "/v1/login");
    fail(HttpStatusCode.Unauthorized, undefined, "/v1/login");
    send("POST", "/v1/refresh");
    fail(HttpStatusCode.Unauthorized, undefined, "/v1/refresh");
    expect(session.refresh).not.toHaveBeenCalled();
    expect(session.endSession).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    setUp({
      isAuthRequest: (request: HttpRequest<unknown>) =>
        request.url === "/v1/items",
    });
    send("POST");
    fail(HttpStatusCode.Unauthorized);
    expect(session.refresh).not.toHaveBeenCalled();
  });

  describe("a read lost on the way", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const lose = () =>
      http.expectOne("/v1/items").error(new ProgressEvent("error"), {
        status: 0,
        statusText: "Unknown Error",
      });

    it("Should be tried again, a second later and two seconds after", () => {
      setUp();
      const answers = send();
      lose();
      vi.advanceTimersByTime(retryDelayMs);
      lose();
      vi.advanceTimersByTime(2 * retryDelayMs);
      http.expectOne("/v1/items").flush({ ok: true });
      expect(answers).toEqual([{ ok: true }]);
    });

    it("Should fail after its tries", () => {
      setUp();
      send();
      lose();
      for (let attempt = 1; attempt <= readRetries; attempt++) {
        vi.advanceTimersByTime(attempt * retryDelayMs);
        lose();
      }
      expect(failures).toEqual([unknown]);
    });

    it("Should be tried while the API restarts, up to its tries", () => {
      setUp();
      send();
      fail(HttpStatusCode.ServiceUnavailable, "<html>503</html>");
      for (let attempt = 1; attempt <= restartRetries; attempt++) {
        vi.advanceTimersByTime(attempt * retryDelayMs);
        fail(HttpStatusCode.BadGateway, "<html>502</html>");
      }
      expect(failures).toEqual([unknown]);
    });

    it("Should not be tried again as a write, nor when the app says no", () => {
      setUp();
      send("POST");
      lose();
      expect(failures).toEqual([unknown]);
      TestBed.resetTestingModule();
      setUp({ retryReads: false });
      send();
      lose();
      expect(failures).toEqual([unknown]);
    });
  });
});
