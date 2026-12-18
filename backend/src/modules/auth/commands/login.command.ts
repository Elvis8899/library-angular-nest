import {
  B,
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  RTE,
  TE,
} from "@elvis8899/kit-server";
import { identifyRequester } from "@elvis8899/kit-server/audit";
import { Sessions } from "@elvis8899/kit-server/sessions";
import { AuthResponse } from "@library/contracts";
import {
  accountDeactivatedException,
  wrongAuthException,
} from "@modules/auth/domain/auth.errors";
import { LoginInput } from "@modules/auth/domain/credentials";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { authResponseOf } from "@modules/auth/utils/tokens";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import { z } from "zod";

const Input = z.object({ login: LoginInput });
type Input = z.output<typeof Input>;

export class LoginCommand extends Command(Input)<AuthResponse> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: Sessions,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected logged({ login }: z.input<typeof Input>): unknown {
    return { email: login.email };
  }

  protected pipeline({ login }: Input) {
    return FPF.pipe(
      //Validate User exists
      orFail(
        perform(this.userRepository).findByEmail(login.email),
        wrongAuthException,
      ),

      // Validate password
      RTE.chainTaskEitherKW((user) =>
        FPF.pipe(
          () => this.passwordHasher.matches(login.password, user.password),
          TE.fromTask,
          TE.chainW(
            B.fold(
              () => TE.left(wrongAuthException()),
              () => TE.right(user),
            ),
          ),
        ),
      ),
      // Checked after the password, so only the account's owner learns it
      RTE.filterOrElseW((user) => user.active, accountDeactivatedException),
      // Its audit entry names the account, which the request came without
      RTE.tapIO((user) => () => {
        identifyRequester(user.id);
      }),
      // A hash weaker than new ones is replaced, now the password is known
      RTE.tap((user) =>
        this.passwordHasher.needsRehash(user.password)
          ? FPF.pipe(
              RTE.fromTask(() => this.passwordHasher.hash(login.password)),
              RTE.chain((password) =>
                perform(this.userRepository).save({ ...user, password }),
              ),
            )
          : RTE.right(undefined),
      ),
      RTE.tap((user) => this.recordAccess(user.id)),
      // A new refresh session, the user's expired ones removed
      RTE.chainW((user) =>
        FPF.pipe(
          perform(this.sessions).start(sessionAccountOf(user)),
          RTE.map(authResponseOf(user)),
        ),
      ),
    );
  }

  // The users list shows each account's last access
  private recordAccess = (id: string) =>
    perform(this.userRepository).recordAccess({ id, at: this.clock.now() });
}
injectable(LoginCommand, [UserRepository, PasswordHasher, Sessions, Clock]);
