import { defineModule, Provider, Token } from "@elvis8899/kit-server";
import {
  AccessVersions,
  AccessVersionStore,
} from "@elvis8899/kit-server/sessions";
import { CreateUser } from "@modules/user/commands/createUser.command";
import { DeactivateUser } from "@modules/user/commands/deactivateUser.command";
import { DeleteUser } from "@modules/user/commands/deleteUser.command";
import { ReactivateUser } from "@modules/user/commands/reactivateUser.command";
import { UpdateUser } from "@modules/user/commands/updateUser.command";
import { RealUserRepository } from "@modules/user/database/realUser.repository";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserAccessVersions } from "@modules/user/database/userAccessVersions";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import { GetUserByIdQuery } from "@modules/user/queries/getUserById.query";
import { PaginatedUsersQuery } from "@modules/user/queries/paginatedUsers.query";
import { userBindings } from "@modules/user/user.bindings";
import { BcryptPasswordHasher } from "@modules/user/utils/bcryptPasswordHasher";

const commands = [
  CreateUser,
  UpdateUser,
  DeleteUser,
  DeactivateUser,
  ReactivateUser,
];
const queries = [PaginatedUsersQuery, GetUserByIdQuery];
// PasswordHasher and UserRepository: the auth module logs users in with
// them; AccessVersionStore: its sessions read the users' access versions
const services = [{ provide: PasswordHasher, useClass: BcryptPasswordHasher }];
const repositories = [
  { provide: UserRepository, useClass: RealUserRepository },
  { provide: AccessVersionStore, useClass: UserAccessVersions },
];

const providers: readonly Provider[] = [
  ...commands,
  ...queries,
  ...services,
  ...repositories,
];

// What it takes of other modules' providers: the access versions it tells
// of a change (auth's sessions)
const uses: readonly Token[] = [AccessVersions];

export const userModule = defineModule({
  name: "user",
  providers,
  uses,
  routes: userBindings,
});
