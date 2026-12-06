import {
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  RTE,
} from "@elvis8899/kit-server";
import { Sessions } from "@elvis8899/kit-server/sessions";
import { AuthResponse } from "@library/contracts";
import { invalidRefreshTokenException } from "@modules/auth/domain/auth.errors";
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
      // Its signature, expiry, audience and issuer, and a session
      perform(this.sessions).refreshClaims(refreshToken),

      // The user still exists and is active; the sessions check its token
      // version (logout, deactivation or a new password ended them), rotate
      // the session (a token used again ends it, but the one just replaced
      // within a minute) and sign new tokens with the user's current data
      RTE.chainW((claims) =>
        FPF.pipe(
          orFail(
            perform(this.userRepository).findById(claims.sub),
            invalidRefreshTokenException,
          ),
          RTE.filterOrElseW(
            (user) => user.active,
            invalidRefreshTokenException,
          ),
          RTE.bindTo("user"),
          RTE.bindW("tokens", ({ user }) =>
            perform(this.sessions).rotate(claims, sessionAccountOf(user)),
          ),
        ),
      ),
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
