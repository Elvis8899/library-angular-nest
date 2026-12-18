import { Credentials, ROLE } from "@app/models/credentials.entity";
import {
  AuthenticationService,
  LoginContext,
} from "@app/services/authentication.service";
import { CredentialsService } from "@app/services/credentials.service";
import {
  apiTesting,
  createServiceFactory,
  SpectatorService,
  SpyObject,
} from "@elvis8899/kit-angular-testing";
import { firstValueFrom, of, throwError } from "rxjs";

describe("AuthService", () => {
  const loginContext: LoginContext = {
    email: "email",
    password: "password",
  };

  const credential: Credentials = {
    accessToken: "string",
    refreshToken: "string",
    user: {
      id: "id",
      name: "name",
      email: "email",
      role: ROLE.ADMIN,
    },
  };
  //

  // The session's routes, each a mock its tests set and check
  const api = apiTesting();
  const login = api.fn("POST login");
  const logout = api.fn("POST logout");
  const changePassword = api.fn("PUT users/me/password");
  let credentialServiceMock: SpyObject<CredentialsService>;
  let spectator: SpectatorService<AuthenticationService>;
  const createService = createServiceFactory({
    service: AuthenticationService,
    providers: [api.provider],
    mocks: [CredentialsService],
  });

  beforeEach(() => {
    spectator = createService();
    api.clearCalls();
    login.mockReset().mockReturnValue(of(credential));
    logout.mockReset();
    changePassword.mockReset();
    credentialServiceMock = spectator.inject(CredentialsService);
    credentialServiceMock.enter.mockImplementation((login) => of(login));
    credentialServiceMock.end.mockReturnValue(true);
  });

  it("On login, should set credentials", () => {
    // When saving the credentials
    spectator.service.login(loginContext).subscribe();

    expect(login).toHaveBeenCalledWith({ body: loginContext });
    expect(credentialServiceMock.enter).toHaveBeenCalledWith(credential);
  });

  it("On logout, should clear credentials", () => {
    // When saving the credentials
    credentialServiceMock.end.mockReturnValue(true);
    let res = false;
    spectator.service.logout().subscribe({ next: (v) => (res = v) });

    expect(credentialServiceMock.end).toHaveBeenCalled();
    expect(res).toBe(true);
  });

  it("On logout while authenticated, should revoke tokens on the server", () => {
    credentialServiceMock.isAuthenticated.mockReturnValue(true);
    credentialServiceMock.end.mockReturnValue(true);
    logout.mockReturnValue(of(undefined));

    let res = false;
    spectator.service.logout().subscribe({ next: (v) => (res = v) });

    expect(logout).toHaveBeenCalledTimes(1);
    expect(credentialServiceMock.end).toHaveBeenCalled();
    expect(res).toBe(true);
  });

  it("On logout, should clear credentials even if the server call fails", () => {
    credentialServiceMock.isAuthenticated.mockReturnValue(true);
    credentialServiceMock.end.mockReturnValue(true);
    logout.mockReturnValue(throwError(() => new Error("offline")));

    let res = false;
    spectator.service.logout().subscribe({ next: (v) => (res = v) });

    expect(credentialServiceMock.end).toHaveBeenCalled();
    expect(res).toBe(true);
  });

  it("On logout, should say when another account's login stays", () => {
    credentialServiceMock.end.mockReturnValue(false);

    let res = true;
    spectator.service.logout().subscribe({ next: (v) => (res = v) });

    expect(res).toBe(false);
  });

  it("On a new password, should send it and store the session's new tokens", async () => {
    changePassword.mockReturnValue(of(credential));
    const change = { currentPassword: "antiga", newPassword: "nova" };

    const answer = await firstValueFrom(
      spectator.service.changePassword(change),
    );

    expect(changePassword).toHaveBeenCalledWith({ body: change });
    expect(credentialServiceMock.enter).toHaveBeenCalledWith(credential);
    expect(answer).toEqual(credential);
  });
});
