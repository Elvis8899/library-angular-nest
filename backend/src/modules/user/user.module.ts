import { defineModule, Provider } from "@elvis8899/kit-server";
import { CreateUser } from "@modules/user/commands/createUser.command";
import { DeactivateUser } from "@modules/user/commands/deactivateUser.command";
import { DeleteUser } from "@modules/user/commands/deleteUser.command";
import { ReactivateUser } from "@modules/user/commands/reactivateUser.command";
import { UpdateUser } from "@modules/user/commands/updateUser.command";
import { RealUserRepository } from "@modules/user/database/realUser.repository";
import { UserRepository } from "@modules/user/database/user.repository.port";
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
// PasswordHasher and UserRepository: the auth module logs users in with them
const services = [{ provide: PasswordHasher, useClass: BcryptPasswordHasher }];
const repositories = [
  { provide: UserRepository, useClass: RealUserRepository },
];

const providers: readonly Provider[] = [
  ...commands,
  ...queries,
  ...services,
  ...repositories,
];

export const userModule = defineModule({
  name: "user",
  providers,
  routes: userBindings,
});
