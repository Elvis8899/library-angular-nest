import {
  Clock,
  Command,
  FPF,
  injectable,
  perform,
  RTE,
} from "@elvis8899/kit-server";
import { identifyRequester, noteForAudit } from "@elvis8899/kit-server/audit";
import { Sessions } from "@elvis8899/kit-server/sessions";
import { AuthResponse } from "@library/contracts";
import { RefreshTokenInput } from "@modules/auth/domain/credentials";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { authResponseOf } from "@modules/auth/utils/tokens";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { z } from "zod";

const Input = z.object({ refresh: RefreshTokenInput });
type Input = z.output<typeof Input>;

export class RefreshTokenCommand extends Command(Input)<AuthResponse> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly sessions: Sessions,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected logged(): unknown {
    return undefined;
  }

  protected pipeline({ refresh: { refreshToken } }: Input) {
    return FPF.pipe(
      // The token checked, its user found and active, the session rotated
      // (a token used again ends it, but the one just replaced within a
      // minute) and new tokens signed with the user's current data; refused
      // after logout, deactivation or a new password, which ended it
      this.sessions.refresh(refreshToken, {
        find: this.userRepository.findById,
        mayRefresh: (user) => user.active,
        account: sessionAccountOf,
      }),
      // Its audit entry names the account and the session, and a replay of
      // the token just replaced
      RTE.tapIO(({ user, sid, replayed }) => () => {
        identifyRequester(user.id);
        noteForAudit({ id: sid, ...(replayed && { replay: true }) });
      }),
      RTE.tap(({ user }) =>
        perform(this.userRepository).recordAccess({
          id: user.id,
          at: this.clock.now(),
        }),
      ),
      RTE.map(({ user, tokens }) => authResponseOf(user)(tokens)),
    );
  }
}
injectable(RefreshTokenCommand, [UserRepository, Sessions, Clock]);
