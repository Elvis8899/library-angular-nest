import { defineModule, factory, Provider, Token } from "@elvis8899/kit-server";
import { authBindings } from "@modules/auth/auth.bindings";
import { jwtOptions } from "@modules/auth/auth.config";
import { AuthCheck } from "@modules/auth/checks/auth.check";
import { LoginCommand } from "@modules/auth/commands/login.command";
import { LogoutCommand } from "@modules/auth/commands/logout.command";
import { RefreshTokenCommand } from "@modules/auth/commands/refreshToken.command";
import { RealRefreshSessionRepository } from "@modules/auth/database/realRefreshSession.repository";
import { RealTokenRevocationRepository } from "@modules/auth/database/realTokenRevocation.repository";
import { RefreshSessionRepository } from "@modules/auth/database/refreshSession.repository.port";
import { TokenRevocationRepository } from "@modules/auth/database/tokenRevocation.repository.port";
import { JwtService } from "@modules/auth/utils/jwtService";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";

const commands = [LoginCommand, RefreshTokenCommand, LogoutCommand];
// AuthCheck: every route but a public one checks its token first; the
// socket's handshake verifies tokens the same way (shared/socket)
const services = [AuthCheck];
const repositories = [
  { provide: RefreshSessionRepository, useClass: RealRefreshSessionRepository },
  {
    provide: TokenRevocationRepository,
    useClass: RealTokenRevocationRepository,
  },
];
// Access tokens are signed and verified with the configured secret,
// audience and issuer (refresh tokens with their own options)
const tokens = [factory(JwtService, [], () => new JwtService(jwtOptions()))];

const providers: readonly Provider[] = [
  ...commands,
  ...services,
  ...repositories,
  ...tokens,
];

// What it takes of other modules' providers: the accounts it logs in (user)
const uses: readonly Token[] = [UserRepository, PasswordHasher];

export const authModule = defineModule({
  name: "auth",
  providers,
  uses,
  routes: authBindings,
});
