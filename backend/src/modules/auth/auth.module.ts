import { defineModule, Provider, Token } from "@elvis8899/kit-server";
import {
  AccessVersionStore,
  RefreshSessionStore,
} from "@elvis8899/kit-server/sessions";
import { authBindings } from "@modules/auth/auth.bindings";
import { ChangePasswordCommand } from "@modules/auth/commands/changePassword.command";
import { LoginCommand } from "@modules/auth/commands/login.command";
import { LogoutCommand } from "@modules/auth/commands/logout.command";
import { RefreshTokenCommand } from "@modules/auth/commands/refreshToken.command";
import { RealRefreshSessionRepository } from "@modules/auth/database/realRefreshSession.repository";
import { authSessionProviders } from "@modules/auth/utils/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";

const commands = [
  LoginCommand,
  RefreshTokenCommand,
  LogoutCommand,
  ChangePasswordCommand,
];
const repositories = [
  { provide: RefreshSessionStore, useClass: RealRefreshSessionRepository },
];

const providers: readonly Provider[] = [
  ...commands,
  // The kit's sessions: AccessTokenCheck, every route's first check but a
  // public one's, and Sessions, whose handshake the sockets ask too, and
  // SocketSessions, which closes them (liveUpdates); AccessVersions, which
  // the user module tells of a change
  ...authSessionProviders,
  ...repositories,
];

// What it takes of other modules' providers: the accounts it logs in and
// their access versions (user)
const uses: readonly Token[] = [
  UserRepository,
  PasswordHasher,
  AccessVersionStore,
];

export const authModule = defineModule({
  name: "auth",
  providers,
  uses,
  routes: authBindings,
});
