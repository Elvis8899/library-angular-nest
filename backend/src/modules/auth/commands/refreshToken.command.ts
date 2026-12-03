import {
  B,
  Clock,
  Command,
  E,
  FPF,
  injectable,
  orFail,
  perform,
  RealUUIDGeneratorService,
  RTE,
  TE,
} from "@elvis8899/kit-server";
import { AuthResponse } from "@library/contracts";
import { RefreshSessionRepository } from "@modules/auth/database/refreshSession.repository.port";
import { invalidRefreshTokenException } from "@modules/auth/domain/auth.errors";
import {
  RefreshTokenClaims,
  RefreshTokenInput,
} from "@modules/auth/domain/credentials";
import { JwtService } from "@modules/auth/utils/jwtService";
import {
  generateTokens,
  refreshSessionExpiry,
  RefreshTokenRef,
  refreshVerifyOptions,
} from "@modules/auth/utils/tokens";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { z } from "zod";

const Input = z.object({ refresh: RefreshTokenInput });
type Input = z.output<typeof Input>;

export class RefreshTokenCommand extends Command(Input)<AuthResponse> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly refreshSessionRepository: RefreshSessionRepository,
    private readonly uuidGeneratorService: RealUUIDGeneratorService,
    private readonly jwtService: JwtService,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected logged(): unknown {
    return undefined;
  }

  protected pipeline({ refresh: { refreshToken } }: Input) {
    return FPF.pipe(
      //Validate refresh token signature, expiration, audience and issuer
      RTE.fromTaskEither(
        FPF.pipe(
          TE.tryCatch(
            () =>
              this.jwtService.verifyAsync<object>(
                refreshToken,
                refreshVerifyOptions,
              ),
            () => invalidRefreshTokenException(),
          ),
          // Tokens issued before rotation have no session: log in again
          TE.chainEitherKW((payload) =>
            E.tryCatch(
              () => RefreshTokenClaims.parse(payload),
              () => invalidRefreshTokenException(),
            ),
          ),
        ),
      ),

      //Validate User still exists and is active, and the token was not
      //revoked (logout, deactivation or a user update increments the
      //user's token version),
      //then use the user's current data for new tokens
      RTE.chain((claims) =>
        FPF.pipe(
          orFail(
            perform(this.userRepository).findById(claims.sub),
            invalidRefreshTokenException,
          ),
          RTE.filterOrElseW(
            (user) => user.active && user.tokenVersion === claims.ver,
            invalidRefreshTokenException,
          ),
          RTE.bindTo("user"),
          RTE.bindW("next", () => this.rotateSession(claims)),
          RTE.tap(({ user }) =>
            perform(this.userRepository).recordAccess({
              id: user.id,
              at: this.clock.now(),
            }),
          ),
        ),
      ),
      RTE.chainTaskK(
        ({ user, next }) =>
          () =>
            generateTokens(this.jwtService)(user, next),
      ),
    );
  }

  // A refresh token is single-use. Using one again means it may have been
  // stolen, so the whole session is revoked: both the attacker and the user
  // have to log in again.
  private rotateSession = ({ sid, jti }: RefreshTokenClaims) => {
    const next: RefreshTokenRef = {
      sessionId: sid,
      jti: this.uuidGeneratorService.generateUUID(),
    };
    return FPF.pipe(
      perform(this.refreshSessionRepository).rotate({
        id: sid,
        jti,
        newJti: next.jti,
        expiresAt: refreshSessionExpiry(),
      }),
      RTE.chainW(
        B.fold(
          () =>
            FPF.pipe(
              perform(this.refreshSessionRepository).deleteById(sid),
              RTE.chainW(() => RTE.left(invalidRefreshTokenException())),
            ),
          () => RTE.right(next),
        ),
      ),
    );
  };
}
injectable(RefreshTokenCommand, [
  UserRepository,
  RefreshSessionRepository,
  RealUUIDGeneratorService,
  JwtService,
  Clock,
]);
