import { O, TE } from "@elvis8899/kit-server";
import { TokenRevocation } from "@modules/auth/domain/tokenRevocation.entity";

/**
 * The revocations AuthGuard checks. UserRepository.revokeTokens writes
 * them, with the token version they come from.
 */
export abstract class TokenRevocationRepository {
  findByUserId!: (
    userId: string,
  ) => TE.TaskEither<Error, O.Option<TokenRevocation>>;
}
