import {
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  RTE,
  TE,
  UUID,
} from "@elvis8899/kit-server";
import { AccessVersions, Sessions } from "@elvis8899/kit-server/sessions";
import { AuthResponse } from "@library/contracts";
import {
  samePasswordException,
  wrongCurrentPasswordException,
} from "@modules/auth/domain/auth.errors";
import { ChangePasswordInput } from "@modules/auth/domain/credentials";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { authResponseOf } from "@modules/auth/utils/tokens";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import { changeOwnPassword } from "@modules/user/domain/user.entity";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { z } from "zod";

const Input = z.object({
  change: ChangePasswordInput,
  // Who asks, from the access token
  userId: UUID,
  // The session asking (its access token's), which goes on with the new
  // tokens; none in a token from before they carried it
  sid: z.string().optional(),
});
type Input = z.output<typeof Input>;

/**
 * A user's own new password, given with the current one. It ends the
 * account's other sessions, their sockets closed, and answers this one new
 * tokens: its socket stays open (`AccessVersions.ended`'s `except`), so its
 * tab isn't told to refresh with the refresh token this write ended before
 * the answer reaches it.
 */
export class ChangePasswordCommand extends Command(Input)<AuthResponse> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: Sessions,
    private readonly accessVersions: AccessVersions,
    private readonly clock: Clock,
  ) {
    super();
  }

  // Never the passwords
  protected logged({ userId }: z.input<typeof Input>): unknown {
    return { userId };
  }

  protected pipeline({ change, userId, sid }: Input) {
    const { currentPassword, newPassword } = change;
    const hasher = this.passwordHasher;
    return FPF.pipe(
      orFail(
        perform(this.userRepository).findById(userId),
        userNotFoundException,
      ),

      // The current password proves it's the user, and the new one differs;
      // then the new one is hashed
      RTE.chainTaskEitherKW((user) =>
        FPF.pipe(
          TE.fromTask(() => hasher.matches(currentPassword, user.password)),
          TE.filterOrElseW(FPF.identity, wrongCurrentPasswordException),
          TE.chainTaskK(() => () => hasher.matches(newPassword, user.password)),
          TE.filterOrElseW((same) => !same, samePasswordException),
          TE.chainTaskK(() => () => hasher.hash(newPassword)),
          TE.map((password) =>
            changeOwnPassword(password, this.clock.now())(user),
          ),
        ),
      ),
      RTE.tap((after) => perform(this.userRepository).save(after)),

      // Every session ends (the token version) and every access token is
      // outdated; the other browsers' sockets close, this session's stay
      RTE.tap((after) => perform(this.userRepository).endSessions(after.id)),
      RTE.tap((after) =>
        perform(this.accessVersions).ended([after.id], { except: { sid } }),
      ),

      // A new session at the new versions, for the tab that asked
      RTE.chainW((after) =>
        orFail(
          perform(this.userRepository).findById(after.id),
          userNotFoundException,
        ),
      ),
      RTE.chainW((user) =>
        FPF.pipe(
          perform(this.sessions).start(sessionAccountOf(user)),
          RTE.map(authResponseOf(user)),
        ),
      ),
    );
  }
}
injectable(ChangePasswordCommand, [
  UserRepository,
  PasswordHasher,
  Sessions,
  AccessVersions,
  Clock,
]);
