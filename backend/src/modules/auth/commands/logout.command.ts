import {
  Command,
  FPF,
  injectable,
  perform,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { AccessVersions } from "@elvis8899/kit-server/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { z } from "zod";

const Input = z.object({ userId: UUID });
type Input = z.output<typeof Input>;

/** Ends the user's sessions, on every device: its refresh tokens, and the
 * access tokens of its other open tabs. */
export class LogoutCommand extends Command(Input) {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accessVersions: AccessVersions,
  ) {
    super();
  }

  protected logged({ userId }: z.input<typeof Input>): unknown {
    return userId;
  }

  protected pipeline({ userId }: Input) {
    return FPF.pipe(
      perform(this.userRepository).endSessions(userId),
      RTE.chain(() => perform(this.accessVersions).changed([userId])),
    );
  }
}
injectable(LogoutCommand, [UserRepository, AccessVersions]);
