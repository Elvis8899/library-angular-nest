import { executeTask, HttpError } from "@elvis8899/kit-server";
import {
  AccessTokenCheck,
  AccessVersions,
  JwtService,
  Sessions,
} from "@elvis8899/kit-server/sessions";
import { checkedRequest } from "@elvis8899/kit-server/testing";
import { authConfig } from "@modules/auth/auth.config";
import { AccessChangedException } from "@modules/auth/domain/auth.errors";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useHandlerModule } from "@test/util/handlerModule";

// The kit's access check with the app's sessions: its secrets, audience,
// issuer and refusals
describe("[Unit] JWT verification", () => {
  const ctx = useHandlerModule({ providers: [] }, (get) => ({
    check: get(AccessTokenCheck),
    sessions: get(Sessions),
    jwtService: get(JwtService),
    users: get(UserRepository),
    accessVersions: get(AccessVersions),
  }));
  const user = new UserBuilder().build();

  beforeEach(async () => {
    await executeTask(ctx.users.save(user));
  });

  const withToken = (token: string) =>
    checkedRequest({ headers: { authorization: `Bearer ${token}` } });
  const login = () => executeTask(ctx.sessions.start(sessionAccountOf(user)));

  const signAccessToken = (options: { audience: string; issuer: string }) =>
    ctx.jwtService.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      { secret: authConfig.secret, ...options },
    );

  it("Should accept an access token issued at login, its claims the request's user", async () => {
    const { accessToken } = await login();
    const request = withToken(accessToken);

    await ctx.check.check(request);

    expect(request.user).toMatchObject({
      sub: user.id,
      email: user.email,
      role: user.role,
      av: 0,
      aud: authConfig.audience,
      iss: authConfig.issuer,
    });
  });

  it.each([
    ["audience", { audience: "another-app", issuer: authConfig.issuer }],
    ["issuer", { audience: authConfig.audience, issuer: "another-issuer" }],
  ])("Should reject a token with the wrong %s", async (_, options) => {
    const token = await signAccessToken(options);

    await expect(ctx.check.check(withToken(token))).rejects.toBeInstanceOf(
      HttpError,
    );
  });

  it("Should reject a refresh token used as access token", async () => {
    const { refreshToken } = await login();

    await expect(
      ctx.check.check(withToken(refreshToken)),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it("Should refuse with auth.accessChanged a token from before the sessions ended", async () => {
    const { accessToken } = await login();
    await executeTask(ctx.users.endSessions(user.id));
    await executeTask(ctx.accessVersions.changed([user.id]));

    await expect(
      ctx.check.check(withToken(accessToken)),
    ).rejects.toBeInstanceOf(AccessChangedException);
  });
});
