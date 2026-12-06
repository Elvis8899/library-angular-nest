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
import { Router } from "@angular/router";
import { Credentials, ROLE } from "@app/models/credentials.entity";
import { AuthenticationService } from "@app/services/authentication.service";
import { CredentialsService } from "@app/services/credentials.service";
import { apiInterceptors } from "@app/shared/interceptors/apiInterceptors";
import { Logger, LogLevel, retryDelayMs } from "@elvis8899/kit-angular";
import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";
import { environment } from "@env/environment";
import { TranslateService } from "@ngx-translate/core";
import { of } from "rxjs";

Logger.level = LogLevel.Off;

describe("apiInterceptors", () => {
  let spectator: SpectatorInjectionContext;
  let http: HttpTestingController;
  let client: HttpClient;
  let failure: { message?: string; code?: string } | undefined;
  const credentials: Credentials = {
    accessToken: "old",
    refreshToken: "refresh",
    user: { id: "id", name: "name", email: "email", role: ROLE.CLIENT },
  };
  const createContext = createInjectionContextFactory({
    mocks: [TranslateService, Router, AuthenticationService],
    providers: [
      provideHttpClient(withInterceptors(apiInterceptors)),
      provideHttpClientTesting(),
    ],
  });

  beforeEach(() => {
    spectator = createContext();
    http = spectator.inject(HttpTestingController);
    client = spectator.inject(HttpClient);
    failure = undefined;
    const translate = spectator.inject(TranslateService);
    translate.getCurrentLang.mockReturnValue("pt-BR");
    // The key, as ngx-translate answers one it has no text for
    translate.instant.mockImplementation((key: string) => key);
  });

  afterEach(() => http.verify());

  const send = (url = "/v1/users") =>
    client.put(url, {}).subscribe({ error: (error) => (failure = error) });

  it("Should send the token and the language, the default one before one is in use", () => {
    spectator.inject(CredentialsService).setCredentials(credentials);
    send();
    const sent = http.expectOne("/v1/users");
    sent.flush({});
    expect(sent.request.headers.get("Authorization")).toBe("Bearer old");
    expect(sent.request.headers.get("Accept-Language")).toBe("pt");

    spectator.inject(CredentialsService).clearCredentials();
    spectator.inject(TranslateService).getCurrentLang.mockReturnValue(null);
    send();
    const again = http.expectOne("/v1/users");
    again.flush({});
    expect(again.request.headers.has("Authorization")).toBe(false);
    expect(again.request.headers.get("Accept-Language")).toBe(
      environment.defaultLanguage.substring(0, 2),
    );
  });

  it.each([
    ["in the screen's language", "en-US", "CPF already used"],
    ["in Portuguese when it has none in the screen's", "es", "CPF já usado"],
  ])("Should show an API error's text %s", (_, language, message) => {
    spectator.inject(TranslateService).getCurrentLang.mockReturnValue(language);
    const messages = { "pt-BR": "CPF já usado", "en-US": "CPF already used" };
    send();
    http
      .expectOne("/v1/users")
      .flush(
        { message: "CPF já usado", messages, code: "user.cpfTaken" },
        { status: HttpStatusCode.Conflict, statusText: "Conflict" },
      );
    expect(failure).toEqual({ message, messages, code: "user.cpfTaken" });
  });

  it("Should pass on an API error without a code, and an unknown one for what isn't the API's", () => {
    send();
    http
      .expectOne("/v1/users")
      .flush(
        { message: "Erro" },
        { status: HttpStatusCode.UnprocessableEntity, statusText: "Error" },
      );
    expect(failure).toEqual({ message: "Erro" });
    send();
    http.expectOne("/v1/users").flush("<html>502</html>", {
      status: HttpStatusCode.BadGateway,
      statusText: "Bad Gateway",
    });
    expect(failure?.message).toBe("errors.unknown");
  });

  it("Should log out on a 401 without a refresh token", () => {
    send();
    http
      .expectOne("/v1/users")
      .flush(
        { message: "Unauthorized" },
        { status: HttpStatusCode.Unauthorized, statusText: "Unauthorized" },
      );
    expect(
      spectator.inject(AuthenticationService).refresh,
    ).not.toHaveBeenCalled();
    expect(spectator.inject(Router).navigate).toHaveBeenCalledWith(["/login"]);
  });

  it("Should refresh the tokens and send the request again on a 401", () => {
    spectator.inject(CredentialsService).setCredentials(credentials);
    spectator
      .inject(AuthenticationService)
      .refresh.mockReturnValue(of({ ...credentials, accessToken: "new" }));
    send();
    http
      .expectOne("/v1/users")
      .flush(
        { message: "Unauthorized" },
        { status: HttpStatusCode.Unauthorized, statusText: "Unauthorized" },
      );
    const retry = http.expectOne("/v1/users");
    expect(retry.request.headers.get("Authorization")).toBe("Bearer new");
    retry.flush({});
    expect(failure).toBeUndefined();
    expect(spectator.inject(CredentialsService).credentials).toEqual(
      credentials,
    );
  });

  it("Should forget the login when the session ends", () => {
    spectator.inject(CredentialsService).setCredentials(credentials);
    send();
    http
      .expectOne("/v1/users")
      .flush(
        { message: "Forbidden" },
        { status: HttpStatusCode.Forbidden, statusText: "Forbidden" },
      );
    expect(spectator.inject(CredentialsService).credentials).toBeNull();
    expect(spectator.inject(Router).navigate).toHaveBeenCalledWith(["/login"]);
  });

  it("Should go home, still logged in, when a changed access no longer opens what was asked", () => {
    spectator.inject(CredentialsService).setCredentials(credentials);
    spectator
      .inject(AuthenticationService)
      .refresh.mockReturnValue(of({ ...credentials, accessToken: "new" }));
    send();
    http
      .expectOne("/v1/users")
      .flush(
        { message: "Seu acesso mudou", code: "auth.accessChanged" },
        { status: HttpStatusCode.Unauthorized, statusText: "Unauthorized" },
      );
    http
      .expectOne("/v1/users")
      .flush(
        { message: "Forbidden" },
        { status: HttpStatusCode.Forbidden, statusText: "Forbidden" },
      );
    expect(failure?.message).toBe("auth.accessLost");
    expect(spectator.inject(Router).navigate).toHaveBeenCalledExactlyOnceWith([
      "/",
    ]);
    expect(spectator.inject(CredentialsService).credentials).toEqual(
      credentials,
    );
  });

  it("Should try a lost refresh again, which the API accepts for a minute", () => {
    vi.useFakeTimers();
    try {
      const answers: unknown[] = [];
      client
        .post("/v1/refresh", { refreshToken: "refresh" })
        .subscribe((answer) => answers.push(answer));
      http.expectOne("/v1/refresh").error(new ProgressEvent("error"), {
        status: 0,
        statusText: "Unknown Error",
      });
      vi.advanceTimersByTime(retryDelayMs);
      http.expectOne("/v1/refresh").flush({ accessToken: "new" });
      expect(answers).toEqual([{ accessToken: "new" }]);
    } finally {
      vi.useRealTimers();
    }
  });
});
