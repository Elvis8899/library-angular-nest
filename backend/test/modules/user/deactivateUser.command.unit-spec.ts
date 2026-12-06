import {
  DomainEventPublisher,
  executeTask,
  HttpError,
  O,
} from "@elvis8899/kit-server";
import { AccessVersions } from "@elvis8899/kit-server/sessions";
import { DeactivateUser } from "@modules/user/commands/deactivateUser.command";
import { ReactivateUser } from "@modules/user/commands/reactivateUser.command";
import { UserRepository } from "@modules/user/database/user.repository.port";
import {
  UserDeactivatesSelfException,
  UserNotFoundException,
} from "@modules/user/domain/user.errors";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { useHandlerModule } from "@test/util/handlerModule";

const adminId = createTestId(TableNameEnum.User, 50);
const missingId = createTestId(TableNameEnum.User, 99);

describe("[Unit] Deactivate and reactivate User", () => {
  const ctx = useHandlerModule(
    { providers: [DeactivateUser, ReactivateUser] },
    (get) => ({
      users: get(UserRepository),
      deactivate: get(DeactivateUser),
      reactivate: get(ReactivateUser),
      events: get(DomainEventPublisher),
      accessVersions: get(AccessVersions),
    }),
  );

  const user = new UserBuilder().build();
  const stored = async () =>
    O.toUndefined(await executeTask(ctx.users.findById(user.id)));

  beforeEach(async () => {
    await executeTask(ctx.users.save(user));
  });

  it("Should deactivate the account, keep it and end its sessions", async () => {
    const spy = vi.spyOn(ctx.events, "publishEvent");
    // Its access tokens, current until then
    await executeTask(ctx.accessVersions.isCurrent(user.id, 0));

    await ctx.deactivate.execute({ id: user.id, requesterId: adminId });

    expect(await stored()).toMatchObject({
      active: false,
      tokenVersion: user.tokenVersion + 1,
      accessVersion: user.accessVersion + 1,
      updatedAt: new Date("2026-10-21T12:00:00Z"),
    });
    expect(await executeTask(ctx.accessVersions.isCurrent(user.id, 0))).toBe(
      false,
    );
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: "user.deactivated" }),
    );
  });

  it("Should not let an admin deactivate their own account", async () => {
    const result = ctx.deactivate.execute({
      id: user.id,
      requesterId: user.id,
    });

    await expect(result).rejects.toBeInstanceOf(UserDeactivatesSelfException);
    expect(await stored()).toMatchObject({ active: true });
  });

  it("Should reactivate a deactivated account", async () => {
    await ctx.deactivate.execute({ id: user.id, requesterId: adminId });
    const spy = vi.spyOn(ctx.events, "publishEvent");

    await ctx.reactivate.execute({ id: user.id });

    expect(await stored()).toMatchObject({
      active: true,
      updatedAt: new Date("2026-10-21T12:00:00Z"),
    });
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: "user.reactivated" }),
    );
  });

  it.each([
    [
      "deactivate",
      () => ctx.deactivate.execute({ id: missingId, requesterId: adminId }),
    ],
    ["reactivate", () => ctx.reactivate.execute({ id: missingId })],
  ])("Should not %s a user that doesn't exist", async (_name, run) => {
    await expect(run()).rejects.toBeInstanceOf(UserNotFoundException);
  });

  it.each([
    [
      "deactivate",
      () => ctx.deactivate.execute({ id: "fakeId", requesterId: adminId }),
    ],
    ["reactivate", () => ctx.reactivate.execute({ id: "fakeId" })],
  ])("Should not %s an invalid id", async (_name, run) => {
    await expect(run()).rejects.toBeInstanceOf(HttpError);
  });
});
