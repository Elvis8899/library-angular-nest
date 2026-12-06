import { SessionTokens } from "@elvis8899/kit-server/sessions";
import { AuthResponse } from "@library/contracts";
import { User } from "@modules/user/domain/user.entity";

/** What login and refresh answer: the session's tokens and who they are
 * for. */
export const authResponseOf =
  (user: User) =>
  (tokens: SessionTokens): AuthResponse => ({
    ...tokens,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
