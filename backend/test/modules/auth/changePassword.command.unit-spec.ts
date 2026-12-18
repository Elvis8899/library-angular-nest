import { executeTask, O } from "@elvis8899/kit-server";
import { MemoryAuditLog } from "@elvis8899/kit-server/audit";
import {
  AccessVersions,
  Sessions,
  type AccessChange,
} from "@elvis8899/kit-server/sessions";
import { ChangePasswordCommand } from "@modules/auth/commands/changePassword.command";
import { RefreshTokenCommand } from "@modules/auth/commands/refreshToken.command";
import {
  SamePasswordException,
  WrongCurrentPasswordException,
} from "@modules/auth/domain/auth.errors";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import { UserNotFoundException } from "@modules/user/domain/user.errors";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { useHandlerModule } from "@test/util/handlerModule";
import { z } from "zod";

// What a token says of its session
const Claims = z.object({ sid: z.string(), av: z.number() });
const claimsOf = (token: string) =>
  Claims.parse(
    JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()),
  );

describe("[Unit] ChangePassword", () => {
  const ctx = useHandlerModule(
    { providers: [ChangePasswordCommand, RefreshTokenCommand] },
    (get) => ({
      handler: get(ChangePasswordCommand),
      refreshCommand: get(RefreshTokenCommand),
      users: get(UserRepository),
      hasher: get(PasswordHasher),
      sessions: get(Sessions),
      accessVersions: get(AccessVersions),
      audit: get(MemoryAuditLog),
    }),
  );

  // The user, stored with the password "123456", and two of its sessions:
  // this browser's and another's
  const given = async () => {
    const user = new UserBuilder()
      .withPassword(await ctx.hasher.hash("123456"))
      .build();
    await executeTask(ctx.users.save(user));
    const [here, elsewhere] = [
      await executeTask(ctx.sessions.start(sessionAccountOf(user))),
      await executeTask(ctx.sessions.start(sessionAccountOf(user))),
    ];
    const changes: AccessChange[] = [];
    ctx.accessVersions.watch((change) => changes.push(change));
    return { user, here, elsewhere, changes };
  };

  const refresh = (refreshToken: string) =>
    ctx.refreshCommand.execute({ refresh: { refreshToken } });

  it("Should change the password, end every other session and answer this one new tokens, sparing its sockets", async () => {
    const { user, here, elsewhere, changes } = await given();
    const sid = claimsOf(here.accessToken).sid;

    const answer = await ctx.handler.execute({
      change: { currentPassword: "123456", newPassword: "novaSenha" },
      userId: user.id,
      sid,
    });

    const stored = O.toUndefined(
      await executeTask(ctx.users.findById(user.id)),
    );
    expect(stored).toMatchObject({
      tokenVersion: user.tokenVersion + 1,
      accessVersion: user.accessVersion + 1,
    });
    expect(await ctx.hasher.matches("novaSenha", stored?.password ?? "")).toBe(
      true,
    );
    // The other sessions' sockets close, this one's stay
    expect(changes).toEqual([
      { userIds: [user.id], reason: "ended", except: { sid } },
    ]);
    // Who the tokens are for, at the new versions, in a new session
    expect(answer.user).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
    expect(claimsOf(answer.accessToken).av).toBe(user.accessVersion + 1);
    expect(claimsOf(answer.accessToken).sid).not.toBe(sid);
    // The old access tokens are refused, and the old refresh tokens, both
    // sessions'; the new ones go on
    expect(
      await executeTask(
        ctx.accessVersions.isCurrent(user.id, user.accessVersion),
      ),
    ).toBe(false);
    await expect(refresh(here.refreshToken)).rejects.toThrow();
    await expect(refresh(elsewhere.refreshToken)).rejects.toThrow();
    await expect(refresh(answer.refreshToken)).resolves.toBeDefined();
    // Audited without the passwords
    expect(JSON.stringify(ctx.audit.entries)).not.toContain("novaSenha");
  });

  it("Should spare no socket for a token without its session", async () => {
    const { user, changes } = await given();

    await ctx.handler.execute({
      change: { currentPassword: "123456", newPassword: "novaSenha" },
      userId: user.id,
    });

    expect(changes).toEqual([{ userIds: [user.id], reason: "ended" }]);
  });

  it("Should refuse a wrong current password, or a new one that's the same, changing nothing", async () => {
    const { user, here, changes } = await given();

    await expect(
      ctx.handler.execute({
        change: { currentPassword: "errada", newPassword: "novaSenha" },
        userId: user.id,
      }),
    ).rejects.toBeInstanceOf(WrongCurrentPasswordException);
    await expect(
      ctx.handler.execute({
        change: { currentPassword: "123456", newPassword: "123456" },
        userId: user.id,
      }),
    ).rejects.toBeInstanceOf(SamePasswordException);

    expect(await executeTask(ctx.users.findById(user.id))).toEqual(
      O.some(user),
    );
    expect(changes).toEqual([]);
    await expect(refresh(here.refreshToken)).resolves.toBeDefined();
  });

  it("Should refuse a user that no longer exists", async () => {
    await expect(
      ctx.handler.execute({
        change: { currentPassword: "123456", newPassword: "novaSenha" },
        userId: createTestId(TableNameEnum.User, 9),
      }),
    ).rejects.toBeInstanceOf(UserNotFoundException);
  });
});
