import { executeTask, HttpError, O } from "@elvis8899/kit-server";
import { AccessVersions } from "@elvis8899/kit-server/sessions";
import { LogoutCommand } from "@modules/auth/commands/logout.command";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { useHandlerModule } from "@test/util/handlerModule";

describe("[Unit] Logout", () => {
  const user = new UserBuilder().build();

  const ctx = useHandlerModule({ providers: [LogoutCommand] }, (get) => ({
    userRepository: get(UserRepository),
    logoutCommand: get(LogoutCommand),
    accessVersions: get(AccessVersions),
  }));

  it("Should end the user's sessions, its access tokens refused at once", async () => {
    await executeTask(ctx.userRepository.save(user));
    await executeTask(ctx.accessVersions.isCurrent(user.id, 0));

    await ctx.logoutCommand.execute({ userId: user.id });

    const stored = await executeTask(ctx.userRepository.findById(user.id));
    expect(stored).toEqual(
      O.some(
        expect.objectContaining({
          tokenVersion: user.tokenVersion + 1,
          accessVersion: user.accessVersion + 1,
        }),
      ),
    );
    expect(await executeTask(ctx.accessVersions.isCurrent(user.id, 0))).toBe(
      false,
    );
  });

  it("Should succeed for a user that no longer exists", async () => {
    const resultPromise = ctx.logoutCommand.execute({
      userId: createTestId(TableNameEnum.User, 9),
    });

    await expect(resultPromise).resolves.toBeUndefined();
  });

  it("Should reject an invalid user id", async () => {
    const resultPromise = ctx.logoutCommand.execute({ userId: "not-a-uuid" });

    await expect(resultPromise).rejects.toBeInstanceOf(HttpError);
  });
});
