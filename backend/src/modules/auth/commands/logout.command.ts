import { Command, injectable, perform, UUID } from "@elvis8899/kit-server";
import { Sessions } from "@elvis8899/kit-server/sessions";
import { z } from "zod";

// Who asks and its session, from the access token
const Input = z.object({ userId: UUID, sid: z.string().optional() });
type Input = z.output<typeof Input>;

/**
 * Ends the session that asks, on this device: its refresh tokens, its
 * access tokens and its open tabs' sockets. The user's others go on; every
 * one ends with a new password or a deactivation (`endSessions`, then
 * `AccessVersions.ended`).
 */
export class LogoutCommand extends Command(Input) {
  constructor(private readonly sessions: Sessions) {
    super();
  }

  protected logged({ userId }: z.input<typeof Input>): unknown {
    return userId;
  }

  protected pipeline({ userId, sid }: Input) {
    return perform(this.sessions).end({ sub: userId, sid });
  }
}
injectable(LogoutCommand, [Sessions]);
