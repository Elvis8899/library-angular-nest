import { executeTask } from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { BcryptPasswordHasher } from "@modules/user/utils/bcryptPasswordHasher";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

// Real tokens, from the API's own login: the access token check stays
const e2e = useE2eApp({ resetEachTest: true });
const user = new UserBuilder().build();
// The password the user logs in with, which the stored hash is of
const password = "123456";
const bearing = (token: string) => ({
  headers: { Authorization: `Bearer ${token}` },
});

const login = (given = password) =>
  e2e.api.post("login", { body: { email: user.email, password: given } });
const changePassword = (
  token: string,
  body: { currentPassword: string; newPassword: string },
) => e2e.api.put("users/me/password", { body }, bearing(token));
const refusedRefresh = (refreshToken: string) =>
  e2e.refusal.post("refresh", { body: { refreshToken } });
const sessionExpired = {
  status: HttpStatus.UNAUTHORIZED,
  code: "auth.sessionExpired",
};

beforeEach(async () => {
  await executeTask(
    e2e
      .get(UserRepository)
      .save(
        new UserBuilder()
          .withPassword(await new BcryptPasswordHasher().hash(password))
          .build(),
      ),
  );
});

describe("[e2e] PUT /v1/users/me/password", () => {
  it("Should change the password, ending the other sessions and answering this one new tokens", async () => {
    const [here, elsewhere] = [await login(), await login()];

    const answer = await changePassword(here.accessToken, {
      currentPassword: password,
      newPassword: "novaSenha",
    });

    expect(answer.user.id).toBe(user.id);
    // Both sessions' tokens are over, this tab's new ones go on
    expect(
      await Promise.all([
        refusedRefresh(here.refreshToken),
        refusedRefresh(elsewhere.refreshToken),
        e2e.refusal.get(
          "users/:id",
          { params: { id: user.id } },
          bearing(here.accessToken),
        ),
      ]),
    ).toEqual([
      sessionExpired,
      sessionExpired,
      { status: HttpStatus.UNAUTHORIZED, code: "auth.accessChanged" },
    ]);
    await expect(
      e2e.api.post("refresh", { body: { refreshToken: answer.refreshToken } }),
    ).resolves.toMatchObject({ user: { id: user.id } });
    // The new password logs in, the old one no longer does
    await expect(login("novaSenha")).resolves.toBeDefined();
    expect(
      await e2e.refusal.post("login", {
        body: { email: user.email, password },
      }),
    ).toEqual({
      status: HttpStatus.UNAUTHORIZED,
      code: "auth.wrongCredentials",
    });
  });

  it("Should refuse a wrong current password, or the same one, the session going on", async () => {
    const { accessToken, refreshToken } = await login();
    const refused = (currentPassword: string, newPassword: string) =>
      e2e.refusal.put(
        "users/me/password",
        { body: { currentPassword, newPassword } },
        bearing(accessToken),
      );

    expect(
      await Promise.all([
        refused("errada", "novaSenha"),
        refused(password, password),
      ]),
    ).toEqual([
      {
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: "auth.wrongCurrentPassword",
      },
      { status: HttpStatus.UNPROCESSABLE_ENTITY, code: "auth.samePassword" },
    ]);
    await expect(
      e2e.api.post("refresh", { body: { refreshToken } }),
    ).resolves.toBeDefined();
  });
});
