import {
  Clock,
  Command,
  injectable,
  perform,
  UUID,
} from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { z } from "zod";

const Input = z.object({ userId: UUID });
type Input = z.output<typeof Input>;

/** Revokes every token issued to the user, on every device. */
export class LogoutCommand extends Command(Input) {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected logged({ userId }: z.input<typeof Input>): unknown {
    return userId;
  }

  protected pipeline({ userId }: Input) {
    return perform(this.userRepository).revokeTokens({
      userId,
      at: this.clock.now(),
    });
  }
}
injectable(LogoutCommand, [UserRepository, Clock]);
