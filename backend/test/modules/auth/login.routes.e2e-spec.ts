import { JwtService } from "@elvis8899/kit-server/sessions";
import { BcryptPasswordHasher } from "@modules/user/utils/bcryptPasswordHasher";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

const passwordHasher = new BcryptPasswordHasher();
const authGuardMock = new MockAuthCheckBuilder();

const e2e = useE2eApp({ authCheck: authGuardMock.build() });

beforeAll(async () => {
  const userBuilder = new UserBuilder();
  await e2e.prisma.user.create({
    data: userBuilder
      .withPassword(await passwordHasher.hash(userBuilder.build().password))
      .build(),
  });
});

const login = (body: { email: string; password: string }) =>
  e2e.api.post("login", { body });
const refresh = (refreshToken: string) =>
  e2e.api.post("refresh", { body: { refreshToken } });
const refusedRefresh = (refreshToken: string) =>
  e2e.refusal.post("refresh", { body: { refreshToken } });
const sessionExpired = {
  status: HttpStatus.UNAUTHORIZED,
  code: "auth.sessionExpired",
};

describe("[e2e] POST /v1/login", () => {
  it("Should respond 200 with the tokens for a valid login", async () => {
    const userInfo = new UserBuilder().buildCreateDTO();
    const answer = await login(userInfo);
    expect(answer.accessToken).toBeTruthy();
  });

  it("Should accept the email in any case", async () => {
    const { email, password } = new UserBuilder().build();
    await expect(
      login({ email: email.toUpperCase(), password }),
    ).resolves.toBeDefined();
  });

  it("Should respond 401 for invalid email or password", async () => {
    // Given a potentially valid user
    // with wrong email
    const userWrongEmail = new UserBuilder(0)
      .withEmail("email2@example.com")
      .buildCreateDTO();

    // or with wrong password
    const userWrongPassword = new UserBuilder(0)
      .withPassword("1234567")
      .buildCreateDTO();

    // When it tries to login
    const refusals = [
      await e2e.refusal.post("login", { body: userWrongEmail }),
      await e2e.refusal.post("login", { body: userWrongPassword }),
    ];

    // Then it should respond 401
    const wrongCredentials = {
      status: HttpStatus.UNAUTHORIZED,
      code: "auth.wrongCredentials",
    };
    expect(refusals).toEqual([wrongCredentials, wrongCredentials]);
  });
});

describe("[e2e] POST /v1/refresh", () => {
  it("Should respond 200 with new tokens for a valid refresh token", async () => {
    // Given a logged in user
    const { refreshToken } = await login(new UserBuilder().buildCreateDTO());

    // When it refreshes its tokens
    const tokens = await refresh(refreshToken);

    // Then it should receive new tokens
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();
  });

  it("Should take the token just replaced again, but end the session on an older one", async () => {
    // Given a refresh token exchanged twice since
    const { refreshToken } = await login(new UserBuilder().buildCreateDTO());
    const second = await refresh(refreshToken);
    // Its answer lost: the replaced token, again within the minute
    const retried = await refresh(refreshToken);
    const third = await refresh(retried.refreshToken);

    // When the first one, no longer the one just replaced, is used again
    const reuse = await refusedRefresh(refreshToken);

    // Then it is rejected, and the session ends
    expect([
      reuse,
      await refusedRefresh(third.refreshToken),
      await refusedRefresh(second.refreshToken),
    ]).toEqual([sessionExpired, sessionExpired, sessionExpired]);
  });

  it("Should respond 401 for an invalid refresh token", async () => {
    expect(await refusedRefresh("not-a-jwt")).toEqual(sessionExpired);
  });
});

describe("[e2e] POST /v1/logout", () => {
  it("Should end the session that asks, its user's others going on", async () => {
    // Given a user logged in on two devices
    const [here, elsewhere] = [
      await login(new UserBuilder().buildCreateDTO()),
      await login(new UserBuilder().buildCreateDTO()),
    ];

    // When it logs out of one
    const { sid } = await e2e
      .get(JwtService)
      .verifyAsync<{ sid: string }>(here.accessToken);
    authGuardMock.withSub(here.user.id).withSid(sid);
    await e2e.api.post("logout");
    authGuardMock.reset();

    // Then that one's refresh token is rejected, and the other's works
    expect(await refusedRefresh(here.refreshToken)).toEqual(sessionExpired);
    expect((await refresh(elsewhere.refreshToken)).accessToken).toBeTruthy();
  });
});
