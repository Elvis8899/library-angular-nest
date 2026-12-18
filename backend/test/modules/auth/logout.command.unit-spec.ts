import { executeTask, HttpError, O } from "@elvis8899/kit-server";
import {
  MemoryRefreshSessions,
  SessionHandshake,
  Sessions,
} from "@elvis8899/kit-server/sessions";
import { LogoutCommand } from "@modules/auth/commands/logout.command";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useHandlerModule } from "@test/util/handlerModule";

describe("[Unit] Logout", () => {
  const user = new UserBuilder().build();

  const ctx = useHandlerModule({ providers: [LogoutCommand] }, (get) => ({
    userRepository: get(UserRepository),
    logoutCommand: get(LogoutCommand),
    sessions: get(Sessions),
    stored: get(MemoryRefreshSessions),
  }));

  // A login on a device: its access token, and the session it names
  const login = async () => {
    const { accessToken } = await executeTask(
      ctx.sessions.start(sessionAccountOf(user)),
    );
    const sessions: SessionHandshake = ctx.sessions;
    const { sid } = await sessions.handshake({ token: accessToken });
    return { accessToken, sid };
  };
  const statusOf = async ({ accessToken }: { accessToken: string }) =>
    (await ctx.sessions.verifyAccess(accessToken)).status;

  it("Should end the session that asks, its access tokens refused at once, the user's others going on", async () => {
    await executeTask(ctx.userRepository.save(user));
    const [here, elsewhere] = [await login(), await login()];

    await ctx.logoutCommand.execute({ userId: user.id, sid: here.sid });

    expect([await statusOf(here), await statusOf(elsewhere)]).toEqual([
      "outdated",
      "current",
    ]);
    expect(ctx.stored.held().map(({ id }) => id)).toEqual([elsewhere.sid]);
    expect(await executeTask(ctx.userRepository.findById(user.id))).toEqual(
      O.some(user),
    );
  });

  it("Should succeed for a token from before they named a session, ending none", async () => {
    await executeTask(ctx.userRepository.save(user));
    await login();

    await ctx.logoutCommand.execute({ userId: user.id });

    expect(ctx.stored.held()).toHaveLength(1);
  });

  it("Should reject an invalid user id", async () => {
    const resultPromise = ctx.logoutCommand.execute({ userId: "not-a-uuid" });

    await expect(resultPromise).rejects.toBeInstanceOf(HttpError);
  });
});
