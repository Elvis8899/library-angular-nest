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
import { Injectable, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { ErrorCode } from "@elvis8899/kit-routes";
import { defer, Observable, of, Subject, throwError } from "rxjs";
import { API_URL } from "../api/apiService";
import type { LoginTokens } from "../session/browserLogin";
import { Logger, LogLevel } from "../utils/logger";
import {
  errorInterceptor,
  ErrorInterceptorOptions,
  readRetries,
  RenewedAccess,
  restartRetries,
  retryDelayMs,
  SessionRecovery,
} from "./errorInterceptor";

Logger.level = LogLevel.Off;

type Renewal = () => Observable<RenewedAccess | undefined>;

// This browser's login as the specs drive it: its refresh a mock, the
// token a request was refused with the stored one unless a spec says not
const fakeLogin = () => ({
  current: signal<LoginTokens | null>(null),
  refresh: vi.fn<(refused?: string) => Observable<LoginTokens>>(() => {
    throw new Error("Not expected");
  }),
  replaced: vi.fn<(refused?: string) => LoginTokens | null>(() => null),
  end: vi.fn(() => true),
});

// The app's session as the specs drive it: each answer a mock, nothing
// asked for unless a spec sets it
@Injectable()
class FakeSession extends SessionRecovery {
  readonly login = fakeLogin();
  readonly ended = vi.fn();
  readonly loggedInAgain = vi.fn<
    (request: HttpRequest<unknown>) => Observable<RenewedAccess | undefined>
  >(() => of(undefined));
  readonly lost = vi.fn<() => unknown>(() => undefined);
  override renewals: Partial<Record<ErrorCode, Renewal>> = {};
  override accessChangedCode: ErrorCode | undefined = undefined;

  goToLogin() {
    this.ended();
  }
  override loginAgain(request: HttpRequest<unknown>) {
    return this.loggedInAgain(request);
  }
  override lostAccess() {
    return this.lost();
  }
}

// An app that answers only what it must: the defaults for the rest
@Injectable()
class PlainSession extends SessionRecovery {
  readonly login = fakeLogin();
  readonly ended = vi.fn();
  override accessChangedCode: ErrorCode | undefined = undefined;
  goToLogin() {
    this.ended();
  }
}

const stored = (accessToken: string): LoginTokens => ({
  accessToken,
  refreshToken: "refresh",
});

// Logged in, the refresh answering this
const refreshWith = (
  { login }: { login: ReturnType<typeof fakeLogin> },
  answer: Observable<LoginTokens>,
) => {
  login.current.set(stored("old"));
  login.refresh.mockImplementation(() => answer);
};

const unknown = new Error("Erro desconhecido");
const tokens = (accessToken: string) => of(stored(accessToken));
const messages = { "pt-BR": "Email já usado", "en-US": "Email already in use" };

describe("errorInterceptor", () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let session: FakeSession;
  let failures: unknown[];

  const setUp = (
    options: Partial<ErrorInterceptorOptions> = {},
    given: SessionRecovery = new FakeSession(),
    apiUrl?: string,
  ) => {
    TestBed.configureTestingModule({
      providers: [
        ...(apiUrl === undefined
          ? []
          : [{ provide: API_URL, useValue: apiUrl }]),
        { provide: FakeSession, useValue: given },
        provideHttpClient(
          withInterceptors([
            errorInterceptor({
              session: FakeSession,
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
    session = given as FakeSession;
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

  const answer = (
    status: number,
    body: object | string | null = { message: "Falhou", code: "item.notFound" },
    url = "/v1/items",
  ) => {
    const request = http.expectOne(url);
    request.flush(body, { status, statusText: "Error" });
    return request.request;
  };

  // The request sent again, its token, and what it answers
  const sentAgainWith = (
    status: number,
    body: object | null = {},
    url = "/v1/items",
  ) => {
    const again = http.expectOne(url);
    const authorization = again.request.headers.get("Authorization");
    again.flush(body, { status, statusText: "Again" });
    return authorization;
  };

  afterEach(() => http.verify());

  describe("an API error's text", () => {
    it("Should be the API's error as it came without a language", () => {
      setUp();
      send();
      answer(HttpStatusCode.NotFound, {
        message: "Falhou",
        code: "item.notFound",
        messages,
      });
      // An Error as the body (a test double's) passes as it is
      const error = new Error("error");
      send();
      answer(HttpStatusCode.InternalServerError, error);
      expect(failures).toEqual([
        { message: "Falhou", code: "item.notFound", messages },
        error,
      ]);
      expect(session.ended).not.toHaveBeenCalled();
    });

    it.each([
      ["pt-BR", "Email já usado"],
      ["en-US", "Email already in use"],
      // A language the API doesn't write: the fallback
      ["es-ES", "Email já usado"],
    ])("Should be its text in %s", (language, message) => {
      setUp({ language: () => language, fallbackLanguage: "pt-BR" });
      send();
      answer(HttpStatusCode.Conflict, {
        message: "Mensagem da API",
        code: "user.emailTaken",
        messages,
      });
      expect(failures).toEqual([
        { message, code: "user.emailTaken", messages },
      ]);
    });

    it.each([
      ["without texts", {}],
      ["with texts that aren't an object", { messages: "Texto" }],
      ["without its language's text", { messages: { "en-US": 1 } }],
    ])("Should be the API's message for a body %s", (_, body) => {
      setUp({ language: () => null, fallbackLanguage: "en-US" });
      send();
      answer(HttpStatusCode.Conflict, {
        message: "Mensagem da API",
        code: "user.unknownCode",
        ...body,
      });
      expect(failures).toEqual([
        expect.objectContaining({ message: "Mensagem da API" }),
      ]);
    });

    it("Should be what errorOf makes of it, when the app makes its texts", () => {
      setUp({
        language: () => "en-US",
        errorOf: (body) => ({ ...body, message: "Translated" }),
      });
      send();
      answer(HttpStatusCode.Conflict, {
        message: "Falhou",
        code: "item.notFound",
        messages,
      });
      expect(failures).toEqual([
        { message: "Translated", code: "item.notFound", messages },
      ]);
    });

    it("Should be the unknown error for what isn't the API's JSON", () => {
      setUp({ retryReads: false });
      for (const body of [
        "<html><head><title>502 Bad Gateway</title></head></html>",
        "",
        null,
        { error: "no message" },
      ]) {
        send();
        answer(HttpStatusCode.BadGateway, body);
      }
      expect(failures).toEqual([unknown, unknown, unknown, unknown]);
    });

    it("Should be logged once, whichever way the request failed", () => {
      Logger.level = LogLevel.Error;
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        setUp();
        send("PUT");
        answer(HttpStatusCode.Conflict);
        expect(logged).toHaveBeenCalledOnce();

        session.accessChangedCode = "auth.accessChanged";
        refreshWith(session, tokens("new"));
        session.lost.mockReturnValue(new Error("Seu acesso mudou"));
        send("PUT");
        answer(HttpStatusCode.Unauthorized, {
          message: "Acesso mudou",
          code: "auth.accessChanged",
        });
        sentAgainWith(HttpStatusCode.Forbidden, { message: "Forbidden" });
        expect(logged).toHaveBeenCalledTimes(2);
        expect(logged).toHaveBeenLastCalledWith(
          "[ErrorInterceptor]",
          "Request error",
          new Error("Seu acesso mudou"),
          "/v1/items",
          "PUT",
        );
      } finally {
        logged.mockRestore();
        Logger.level = LogLevel.Off;
      }
    });
  });

  describe("the session's end", () => {
    it.each([HttpStatusCode.Unauthorized, HttpStatusCode.Forbidden])(
      "Should come on a %i without a code, with nothing to refresh with",
      (status) => {
        setUp();
        send("PUT");
        answer(status, { message: "error" });
        expect(session.ended).toHaveBeenCalledOnce();
        expect(failures).toEqual([{ message: "error" }]);
      },
    );

    it("Should not go to the login page when the login is another account's by now", () => {
      setUp();
      session.login.end.mockReturnValue(false);
      send("PUT");
      answer(HttpStatusCode.Unauthorized);
      expect(session.login.end).toHaveBeenCalledOnce();
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should not come on a 403 with a code, a domain refusal", () => {
      setUp({ language: () => "pt-BR" });
      send("POST");
      answer(HttpStatusCode.Forbidden, {
        message: "Mensagem da API",
        code: "user.deactivateSelf",
        messages: { "pt-BR": "Proibido" },
      });
      expect(session.ended).not.toHaveBeenCalled();
      expect(failures).toEqual([
        expect.objectContaining({ message: "Proibido" }),
      ]);
    });

    it("Should be left to the caller of a refused login or refresh", () => {
      setUp();
      refreshWith(session, tokens("new"));
      for (const url of ["/v1/login", "/v1/refresh"]) {
        send("POST", url);
        answer(HttpStatusCode.Unauthorized, { message: "Não" }, url);
      }
      expect(session.login.refresh).not.toHaveBeenCalled();
      expect(session.ended).not.toHaveBeenCalled();
      expect(failures).toHaveLength(2);

      TestBed.resetTestingModule();
      setUp({
        isAuthRequest: (request: HttpRequest<unknown>) =>
          request.url === "/v1/items",
      });
      send("POST");
      answer(HttpStatusCode.Unauthorized);
      expect(session.login.refresh).not.toHaveBeenCalled();
      expect(session.ended).not.toHaveBeenCalled();
    });
  });

  describe("the API's login and refresh", () => {
    it("Should be only those under the API's prefix, not a route that ends like them", () => {
      setUp();
      refreshWith(session, tokens("new"));
      // A change of one's own login
      const answers = send("PUT", "/v1/users/me/login");
      answer(
        HttpStatusCode.Unauthorized,
        { message: "Expirou" },
        "/v1/users/me/login",
      );

      expect(session.login.refresh).toHaveBeenCalledTimes(1);
      http.expectOne("/v1/users/me/login").flush({ login: "ana" });
      expect(answers).toEqual([{ login: "ana" }]);
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should follow the API's URL as provided", () => {
      setUp({}, new FakeSession(), "https://api.example.com/v2/");
      refreshWith(session, tokens("new"));
      send("POST", "https://api.example.com/v2/login");
      answer(
        HttpStatusCode.Unauthorized,
        { message: "Não" },
        "https://api.example.com/v2/login",
      );
      // Another API's login is an ordinary request
      send("POST", "/v1/login");
      answer(HttpStatusCode.Unauthorized, { message: "Não" }, "/v1/login");

      expect(session.login.refresh).toHaveBeenCalledTimes(1);
      http.expectOne("/v1/login").flush({});
    });
  });

  describe("a request lost on the way", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const lose = (url = "/v1/items") =>
      http.expectOne(url).error(new ProgressEvent("error"), {
        status: 0,
        statusText: "Unknown Error",
      });

    it("Should be tried again as a read, a second and then two apart", () => {
      setUp();
      const answers = send();
      // No answer, then the proxy's 503 while the API restarts
      lose();
      vi.advanceTimersByTime(retryDelayMs - 1);
      http.expectNone("/v1/items");
      vi.advanceTimersByTime(1);
      answer(HttpStatusCode.ServiceUnavailable, "");
      vi.advanceTimersByTime(2 * retryDelayMs);
      http.expectOne("/v1/items").flush({ rows: [] });
      expect(answers).toEqual([{ rows: [] }]);
    });

    it("Should fail a read still without an answer after its tries", () => {
      setUp();
      send();
      lose();
      for (let attempt = 1; attempt <= readRetries; attempt++) {
        vi.advanceTimersByTime(attempt * retryDelayMs);
        lose();
      }
      vi.advanceTimersByTime(5 * retryDelayMs);
      http.expectNone("/v1/items");
      expect(failures).toEqual([unknown]);
    });

    it("Should keep trying a read about 15 seconds while the API restarts", () => {
      setUp();
      const answers = send();
      answer(HttpStatusCode.BadGateway, "<html>502</html>");
      for (let attempt = 1; attempt < restartRetries; attempt++) {
        vi.advanceTimersByTime(attempt * retryDelayMs);
        answer(HttpStatusCode.BadGateway, "<html>502</html>");
      }
      vi.advanceTimersByTime(restartRetries * retryDelayMs - 1);
      http.expectNone("/v1/items");
      vi.advanceTimersByTime(1);
      http.expectOne("/v1/items").flush({ rows: [] });
      expect(answers).toEqual([{ rows: [] }]);
    });

    it("Should fail a read the API still doesn't answer after its tries", () => {
      setUp();
      send();
      answer(HttpStatusCode.GatewayTimeout, "");
      for (let attempt = 1; attempt <= restartRetries; attempt++) {
        vi.advanceTimersByTime(attempt * retryDelayMs);
        answer(HttpStatusCode.GatewayTimeout, "");
      }
      http.expectNone("/v1/items");
      expect(failures).toEqual([unknown]);
    });

    it("Should not try again a write, a read the API answered, nor a read when the app says no", () => {
      setUp();
      send("POST");
      lose();
      send();
      answer(HttpStatusCode.InternalServerError, { message: "Erro" });
      vi.advanceTimersByTime(5 * retryDelayMs);
      http.expectNone("/v1/items");
      expect(failures).toEqual([unknown, { message: "Erro" }]);

      TestBed.resetTestingModule();
      setUp({ retryReads: false });
      send();
      lose();
      expect(failures).toEqual([unknown]);
    });

    it("Should not try a lost refresh again but when the app says so", () => {
      setUp();
      send("POST", "/v1/refresh");
      lose("/v1/refresh");
      vi.advanceTimersByTime(5 * retryDelayMs);
      http.expectNone("/v1/refresh");
      expect(failures).toEqual([unknown]);

      // With an API that takes the replaced token again for a while
      TestBed.resetTestingModule();
      setUp({ retryRefresh: true });
      const answers = send("POST", "/v1/refresh");
      lose("/v1/refresh");
      vi.advanceTimersByTime(retryDelayMs);
      answer(HttpStatusCode.ServiceUnavailable, "", "/v1/refresh");
      vi.advanceTimersByTime(2 * retryDelayMs);
      http.expectOne("/v1/refresh").flush({ accessToken: "new" });
      expect(answers).toEqual([{ accessToken: "new" }]);
      // Another write still isn't
      send("POST");
      lose();
      expect(failures).toEqual([unknown]);
    });
  });

  describe("a 401", () => {
    it("Should refresh, and send the request again with the new token", () => {
      setUp();
      const refreshed = new Subject<LoginTokens>();
      refreshWith(session, refreshed);
      const answers = send("PUT");
      answer(HttpStatusCode.Unauthorized);
      refreshed.next(stored("new"));
      expect(sentAgainWith(HttpStatusCode.Ok, { ok: true })).toBe("Bearer new");
      expect(answers).toEqual([{ ok: true }]);
      expect(session.login.refresh).toHaveBeenCalledOnce();
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should end the session when the request sent again gets a 401 too", () => {
      setUp();
      refreshWith(session, tokens("new"));
      send("PUT");
      answer(HttpStatusCode.Unauthorized);
      sentAgainWith(HttpStatusCode.Unauthorized, { message: "Again" });
      expect(session.login.refresh).toHaveBeenCalledOnce();
      expect(session.ended).toHaveBeenCalledOnce();
      expect(failures).toEqual([{ message: "Again" }]);
    });

    it("Should ask to log in again when the refresh fails, then send the request again", () => {
      setUp();
      refreshWith(
        session,
        throwError(() => new Error("ended")),
      );
      session.loggedInAgain.mockReturnValue(tokens("relogged"));
      const answers = send("PUT");
      answer(HttpStatusCode.Unauthorized);
      expect(sentAgainWith(HttpStatusCode.Ok, { ok: true })).toBe(
        "Bearer relogged",
      );
      expect(answers).toEqual([{ ok: true }]);
      expect(session.loggedInAgain).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ method: "PUT", url: "/v1/items" }),
      );
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should end the session when nobody logs in again", () => {
      setUp();
      refreshWith(
        session,
        throwError(() => new Error("ended")),
      );
      send("PUT");
      answer(HttpStatusCode.Unauthorized, { message: "Expirou" });
      expect(session.loggedInAgain).toHaveBeenCalledOnce();
      expect(session.ended).toHaveBeenCalledOnce();
      expect(failures).toEqual([{ message: "Expirou" }]);
    });

    it("Should end the session by default, the app answering only its login and the login page", () => {
      const plain = new PlainSession();
      setUp({}, plain);
      refreshWith(
        plain,
        throwError(() => new Error("ended")),
      );
      send("PUT");
      answer(HttpStatusCode.Unauthorized);
      expect(plain.ended).toHaveBeenCalledOnce();

      // No renewals: a coded 403 is a refusal like any other
      send("PUT");
      answer(HttpStatusCode.Forbidden, {
        message: "Troque a senha",
        code: "auth.passwordChangeRequired",
      });
      // No access change: a guard's 403 after any refresh ends the session
      refreshWith(plain, tokens("new"));
      send("PUT");
      answer(HttpStatusCode.Unauthorized, {
        message: "Acesso mudou",
        code: "auth.accessChanged",
      });
      sentAgainWith(HttpStatusCode.Forbidden, { message: "Forbidden" });
      expect(plain.ended).toHaveBeenCalledTimes(2);
      // An access change without saying where a lost access goes: the same
      plain.accessChangedCode = "auth.accessChanged";
      send("PUT");
      answer(HttpStatusCode.Unauthorized, {
        message: "Acesso mudou",
        code: "auth.accessChanged",
      });
      sentAgainWith(HttpStatusCode.Forbidden, { message: "Forbidden" });
      expect(plain.ended).toHaveBeenCalledTimes(3);
      expect(failures).toHaveLength(4);
    });
  });

  describe("a 401 for a token replaced while the request was on its way", () => {
    const sendWith = (token: string) =>
      client
        .put("/v1/items", {}, { headers: { Authorization: `Bearer ${token}` } })
        .subscribe({ error: (error: unknown) => failures.push(error) });

    beforeEach(() => {
      setUp();
      refreshWith(session, tokens("newest"));
      session.login.replaced.mockImplementation((refused) =>
        refused === "old" ? stored("new") : null,
      );
    });

    it("Should go again with the stored one, without a refresh", () => {
      sendWith("old");
      answer(HttpStatusCode.Unauthorized);
      expect(sentAgainWith(HttpStatusCode.Ok)).toBe("Bearer new");
      expect(session.login.refresh).not.toHaveBeenCalled();
      expect(failures).toEqual([]);
    });

    it("Should refresh when the stored one is refused too", () => {
      sendWith("old");
      answer(HttpStatusCode.Unauthorized);
      expect(sentAgainWith(HttpStatusCode.Unauthorized)).toBe("Bearer new");
      expect(session.login.refresh).toHaveBeenCalledExactlyOnceWith("new");
      expect(sentAgainWith(HttpStatusCode.Ok)).toBe("Bearer newest");
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should lose the access, still logged in, when the new one no longer opens what was asked", () => {
      const lostAccess = new Error("errors.accessChanged");
      session.accessChangedCode = "auth.accessChanged";
      session.lost.mockReturnValue(lostAccess);
      sendWith("old");
      answer(HttpStatusCode.Unauthorized, {
        message: "Seu acesso mudou",
        code: "auth.accessChanged",
      });
      sentAgainWith(HttpStatusCode.Forbidden, { message: "Forbidden" });
      expect(failures).toEqual([lostAccess]);
      expect(session.ended).not.toHaveBeenCalled();
    });
  });

  describe("a refresh that fails", () => {
    const expired = { message: "Unauthorized", statusCode: 401 };
    // As the API answers its database's error: coded, but no refusal
    const broken = {
      message: "Algo deu errado",
      statusCode: 500,
      code: "unknown",
    };
    const limited = { message: "Rate limit exceeded", statusCode: 429 };

    // The apps' refresh: a request of its own, through the interceptor
    const refreshes = () =>
      refreshWith(
        session,
        defer(() => client.post<LoginTokens>("/v1/refresh", {})),
      );

    // A request refused for its expired token, whose refresh then fails
    const sendWithRefresh = (status: number, body: object | string | null) => {
      send("PUT");
      answer(HttpStatusCode.Unauthorized, expired);
      const refresh = http.expectOne("/v1/refresh");
      if (status === 0) refresh.error(new ProgressEvent("error"));
      else refresh.flush(body, { status, statusText: "Error" });
    };

    it.each([
      ["no connection", 0, null, unknown],
      ["a proxy's 502", 502, "<html>502 Bad Gateway</html>", unknown],
      ["the API's 500", 500, { message: "Internal server error" }, undefined],
      ["the API's coded 500", 500, broken, undefined],
      ["too many requests", 429, limited, undefined],
      ["a timeout", 408, { message: "Request Timeout" }, undefined],
      ["a firewall's page", 403, "<html>Blocked</html>", unknown],
    ])(
      "Should keep the login on %s, the request failing with its error",
      (_, status, body, error) => {
        setUp();
        refreshes();
        sendWithRefresh(status, body);
        expect(session.loggedInAgain).not.toHaveBeenCalled();
        expect(session.ended).not.toHaveBeenCalled();
        // The refresh's error, never the 401's "Unauthorized"
        expect(failures).toEqual([error ?? body]);
      },
    );

    it.each([
      ["a coded 401", 401, { message: "Expirou", code: "auth.sessionExpired" }],
      ["an uncoded 401", 401, { message: "Unauthorized" }],
      ["a 401 without a body", 401, null],
      ["a malformed token's 422", 422, { message: "Inválido" }],
    ])(
      "Should ask to log in again on the API's refusal, %s",
      (_, status, body) => {
        setUp();
        refreshes();
        sendWithRefresh(status, body);
        expect(session.loggedInAgain).toHaveBeenCalledOnce();
        expect(session.ended).toHaveBeenCalledOnce();
        expect(failures).toEqual([expired]);
      },
    );

    it("Should refresh again for the next request, which works", () => {
      setUp();
      refreshes();
      sendWithRefresh(0, null);
      const answers = send("PUT");
      answer(HttpStatusCode.Unauthorized, expired);
      http.expectOne("/v1/refresh").flush({ accessToken: "new" });
      expect(sentAgainWith(HttpStatusCode.Ok, { ok: true })).toBe("Bearer new");
      expect(answers).toEqual([{ ok: true }]);
      expect(failures).toEqual([unknown]);
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should tell a refusal after a lost refresh, both the same unknown error", () => {
      setUp();
      refreshes();
      sendWithRefresh(0, null);
      sendWithRefresh(HttpStatusCode.Unauthorized, null);
      expect(session.loggedInAgain).toHaveBeenCalledOnce();
      expect(failures).toEqual([unknown, expired]);
    });

    it("Should ask to log in again on an error of the app's after a lost refresh", () => {
      setUp();
      refreshes();
      sendWithRefresh(0, null);
      // Another tab logged out
      refreshWith(
        session,
        throwError(() => new Error("Logged out")),
      );
      send("PUT");
      answer(HttpStatusCode.Unauthorized, expired);
      expect(session.loggedInAgain).toHaveBeenCalledOnce();
      expect(session.ended).toHaveBeenCalledOnce();
    });
  });

  describe("a renewal", () => {
    const passwordChangeRequired = {
      message: "Troque a senha",
      code: "auth.passwordChangeRequired",
    };
    let renewal: ReturnType<typeof vi.fn<Renewal>>;

    beforeEach(() => {
      setUp();
      renewal = vi.fn<Renewal>(() => tokens("changed"));
      session.renewals = { "auth.passwordChangeRequired": renewal };
    });

    it("Should be asked for its code, then the request sent again, without ending the session", () => {
      const answers = send();
      answer(HttpStatusCode.Forbidden, passwordChangeRequired);
      expect(sentAgainWith(HttpStatusCode.Ok, { ok: true })).toBe(
        "Bearer changed",
      );
      expect(answers).toEqual([{ ok: true }]);
      expect(renewal).toHaveBeenCalledOnce();
      expect(session.login.refresh).not.toHaveBeenCalled();
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should fail the request with the refusal when it gives no tokens", () => {
      renewal.mockReturnValue(of(undefined));
      send();
      answer(HttpStatusCode.Forbidden, passwordChangeRequired);
      expect(failures).toEqual([passwordChangeRequired]);
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should be asked for too when the request sent after a refresh gets its code", () => {
      refreshWith(session, tokens("new"));
      send();
      answer(HttpStatusCode.Unauthorized, null);
      expect(
        sentAgainWith(HttpStatusCode.Forbidden, passwordChangeRequired),
      ).toBe("Bearer new");
      expect(sentAgainWith(HttpStatusCode.Ok)).toBe("Bearer changed");
      expect(renewal).toHaveBeenCalledOnce();
      expect(failures).toEqual([]);
    });
  });

  describe("after the account's access changed", () => {
    const accessChanged = {
      message: "Seu acesso mudou",
      code: "auth.accessChanged",
    };
    const guardRefusal = { message: "Forbidden resource" };
    const lostAccess = new Error("errors.accessChanged");

    // A request answered first with `first`, then, sent again after the
    // refresh, with `retried`
    const refreshedAfter = (
      first: [number, object],
      retried: [number, object],
    ) => {
      refreshWith(session, tokens("new"));
      const answers = send();
      answer(...first);
      expect(sentAgainWith(...retried)).toBe("Bearer new");
      return answers;
    };

    beforeEach(() => {
      setUp();
      session.accessChangedCode = "auth.accessChanged";
      session.lost.mockReturnValue(lostAccess);
    });

    it("Should refresh and send the request again", () => {
      const answers = refreshedAfter(
        [HttpStatusCode.Unauthorized, accessChanged],
        [HttpStatusCode.Ok, { ok: true }],
      );
      expect(answers).toEqual([{ ok: true }]);
      expect(session.lost).not.toHaveBeenCalled();
    });

    it("Should lose the access, still logged in, when the new access no longer opens what was asked", () => {
      refreshedAfter(
        [HttpStatusCode.Unauthorized, accessChanged],
        [HttpStatusCode.Forbidden, guardRefusal],
      );
      expect(failures).toEqual([lostAccess]);
      expect(session.lost).toHaveBeenCalledOnce();
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should end the session when the app doesn't say where a lost access goes", () => {
      session.lost.mockReturnValue(undefined);
      refreshedAfter(
        [HttpStatusCode.Unauthorized, accessChanged],
        [HttpStatusCode.Forbidden, guardRefusal],
      );
      expect(failures).toEqual([guardRefusal]);
      expect(session.ended).toHaveBeenCalledOnce();
    });

    it("Should fail as any other error the request sent again", () => {
      refreshedAfter(
        [HttpStatusCode.Unauthorized, accessChanged],
        [HttpStatusCode.InternalServerError, { message: "Falhou" }],
      );
      expect(failures).toEqual([{ message: "Falhou" }]);
      expect(session.lost).not.toHaveBeenCalled();
      expect(session.ended).not.toHaveBeenCalled();
    });

    it("Should still end the session on a guard's 403 after an expired token's refresh", () => {
      refreshedAfter(
        [HttpStatusCode.Unauthorized, { message: "expired" }],
        [HttpStatusCode.Forbidden, guardRefusal],
      );
      expect(session.lost).not.toHaveBeenCalled();
      expect(session.ended).toHaveBeenCalledOnce();
    });
  });
});
