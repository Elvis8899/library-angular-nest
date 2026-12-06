import { executeTask, HttpError, O } from "@elvis8899/kit-server";
import { JwtService, Sessions } from "@elvis8899/kit-server/sessions";
import { MemoryRefreshSessions } from "@elvis8899/kit-server/testing";
import { authConfig } from "@modules/auth/auth.config";
import { RefreshTokenCommand } from "@modules/auth/commands/refreshToken.command";
import { InvalidRefreshTokenException } from "@modules/auth/domain/auth.errors";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { FakeClock } from "@test/util/fakeClock";
import { useHandlerModule } from "@test/util/handlerModule";

describe("[Unit] Refresh token", () => {
  const user = new UserBuilder().build();

  const refresh = (refreshToken: string) =>
    ctx.refreshTokenCommand.execute({ refresh: { refreshToken } });
  const sessionOf = async (refreshToken: string) => {
    const { sid } = await ctx.jwtService.verifyAsync<{ sid: string }>(
      refreshToken,
      { secret: authConfig.refreshSecret },
    );
    return ctx.refreshSessions.find(sid);
  };

  // A logged in user: stored, with a refresh session and its tokens
  const login = async (loggedIn = user) => {
    await executeTask(ctx.userRepository.save(loggedIn));
    return executeTask(ctx.sessions.start(sessionAccountOf(loggedIn)));
  };

  const ctx = useHandlerModule({ providers: [RefreshTokenCommand] }, (get) => ({
    userRepository: get(UserRepository),
    refreshSessions: get(MemoryRefreshSessions),
    sessions: get(Sessions),
    jwtService: get(JwtService),
    clock: get(FakeClock),
    refreshTokenCommand: get(RefreshTokenCommand),
  }));

  it("Should return new tokens for a valid refresh token", async () => {
    //Given a logged in user
    const { refreshToken } = await login();

    //When we refresh
    const result = await refresh(refreshToken);

    //Then it should return new tokens for that user, in the same session,
    //recording the access
    expect(result.accessToken).toBeTruthy();
    expect(await executeTask(ctx.userRepository.findById(user.id))).toEqual(
      O.some({ ...user, lastAccessAt: new Date("2026-10-21T12:00:00Z") }),
    );
    expect(result.refreshToken).not.toBe(refreshToken);
    expect(result.user).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
    expect(await sessionOf(result.refreshToken)).toEqual(
      await sessionOf(refreshToken),
    );
  });

  it("Should accept the rotated refresh token", async () => {
    const { refreshToken } = await login();
    const first = await refresh(refreshToken);

    const second = await refresh(first.refreshToken);

    expect(second.user.id).toBe(user.id);
  });

  it("Should accept the token just replaced within a minute, its answer lost, and end the session after it", async () => {
    //Given a refresh token a refresh just replaced, at noon
    const { refreshToken } = await login();
    await refresh(refreshToken);

    //When the browser sends it again within the minute
    ctx.clock.set("2026-10-21T12:01:00Z");
    const retried = await refresh(refreshToken);

    //Then it gets new tokens in the same session
    expect(retried.user.id).toBe(user.id);
    expect(await sessionOf(retried.refreshToken)).toEqual(
      await sessionOf(refreshToken),
    );

    //But past the minute it is a reuse: the session ends, the newer token
    //with it
    ctx.clock.set("2026-10-21T12:01:01Z");
    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
    expect(await sessionOf(refreshToken)).toEqual(O.none);
    await expect(refresh(retried.refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should revoke the session when an older refresh token is reused", async () => {
    //Given a refresh token replaced twice since
    const { refreshToken } = await login();
    const second = await refresh(refreshToken);
    const third = await refresh(second.refreshToken);

    //When it is used again
    await ctx.userRepository.recordAccess({ id: user.id, at: new Date(0) })();
    const reuse = refresh(refreshToken);

    //Then it is rejected and the session ends, so the newer token stops
    //working too
    await expect(reuse).rejects.toBeInstanceOf(InvalidRefreshTokenException);
    // A refused refresh isn't an access
    expect(await executeTask(ctx.userRepository.findById(user.id))).toEqual(
      O.some({ ...user, lastAccessAt: new Date(0) }),
    );
    expect(await sessionOf(refreshToken)).toEqual(O.none);
    await expect(refresh(third.refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not refresh without a session", async () => {
    //Given a refresh token whose session no longer exists
    const { refreshToken } = await login();
    const session = await sessionOf(refreshToken);
    if (O.isSome(session))
      await executeTask(ctx.refreshSessions.deleteById(session.value.id));

    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not accept a refresh token issued without a session", async () => {
    //Given a token signed before refresh tokens were rotated
    await executeTask(ctx.userRepository.save(user));
    const refreshToken = await ctx.jwtService.signAsync(
      { sub: user.id, ver: user.tokenVersion },
      { secret: authConfig.refreshSecret },
    );

    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not accept an access token as refresh token", async () => {
    const { accessToken } = await login();

    await expect(refresh(accessToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not accept a malformed refresh token", async () => {
    await expect(refresh("not-a-jwt")).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not accept an empty refresh token", async () => {
    await expect(refresh("")).rejects.toBeInstanceOf(HttpError);
  });

  it("Should not refresh a deactivated account's token", async () => {
    //Given a logged in user whose account is inactive (stored so first: a
    //save keeps the state; deactivating would also end the sessions)
    const { refreshToken } = await login({ ...user, active: false });

    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not refresh if the user no longer exists", async () => {
    //Given a valid refresh token for a user that was deleted
    const { refreshToken } = await login();
    await executeTask(ctx.userRepository.deleteById(user.id));

    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should not refresh after the user's sessions ended", async () => {
    //Given a refresh token issued before logout
    const { refreshToken } = await login();
    await executeTask(ctx.userRepository.endSessions(user.id));

    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenException,
    );
  });

  it("Should sign the user's current access, its tokens refreshed after a change", async () => {
    //Given a logged in user whose access changed since
    const { refreshToken } = await login();
    await executeTask(ctx.userRepository.outdateAccess(user.id));

    //When it refreshes
    const { accessToken } = await refresh(refreshToken);

    //Then its new access token carries the new version
    await expect(
      ctx.jwtService.verifyAsync(accessToken),
    ).resolves.toMatchObject({ sub: user.id, av: 1 });
  });
});
