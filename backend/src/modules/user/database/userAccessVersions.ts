import { FPF, injectable, TE } from "@elvis8899/kit-server";
import { AccessVersionStore } from "@elvis8899/kit-server/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";

/** The kit's AccessVersionStore over the users: each one's
 * `accessVersion`, which auth's sessions hold its access tokens to. */
export class UserAccessVersions implements AccessVersionStore {
  constructor(private readonly users: UserRepository) {}

  versionsOf = (
    userIds: readonly string[],
  ): TE.TaskEither<Error, ReadonlyMap<string, number>> =>
    FPF.pipe(
      this.users.findByIds(userIds),
      TE.map(
        (users) =>
          new Map(users.map(({ id, accessVersion }) => [id, accessVersion])),
      ),
    );
}
injectable(UserAccessVersions, [UserRepository]);
