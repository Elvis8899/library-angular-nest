import { bind, bindRoutes } from "@elvis8899/kit-server";
import { UserRole, userRoutes } from "@library/contracts";
import "@modules/auth/checks/bindingOptions";
import { CreateUser } from "@modules/user/commands/createUser.command";
import { DeactivateUser } from "@modules/user/commands/deactivateUser.command";
import { DeleteUser } from "@modules/user/commands/deleteUser.command";
import { ReactivateUser } from "@modules/user/commands/reactivateUser.command";
import { UpdateUser } from "@modules/user/commands/updateUser.command";
import { GetUserByIdQuery } from "@modules/user/queries/getUserById.query";
import { PaginatedUsersQuery } from "@modules/user/queries/paginatedUsers.query";

// Accounts are the admins'
const admins = [UserRole.Admin];

/** The user module's routes. */
export const userBindings = bindRoutes("Usuários", userRoutes, {
  users: {
    summary: "Listar Usuários",
    roles: admins,
    run: bind(PaginatedUsersQuery, ({ query: { page, limit } }) => ({
      page,
      limit,
    })),
  },
  user: {
    summary: "Encontrar um usuário pelo ID",
    roles: admins,
    run: bind(GetUserByIdQuery, ({ params: { id } }) => ({ id })),
  },
  createUser: {
    summary: "Cria um Usuário.",
    description: "Dado um Usuário válido, ele será criado.",
    roles: admins,
    responses: {
      201: "Usuário criado com sucesso.",
      422: "Usuário inválido.",
    },
    run: bind(CreateUser, ({ body }) => ({ user: body })),
  },
  updateUser: {
    summary: "Atualizar Usuário",
    roles: admins,
    responses: {
      200: "Usuário atualizado com sucesso.",
      422: "Usuário inválido.",
    },
    run: bind(UpdateUser, ({ params: { id }, body }) => ({
      id,
      changes: body,
    })),
  },
  deleteUser: {
    summary: "Deletar Usuário",
    roles: admins,
    responses: {
      default: "Usuário excluído com sucesso.",
      422: "Id inválido.",
    },
    run: bind(DeleteUser, ({ params: { id } }) => ({ id })),
  },
  deactivateUser: {
    summary: "Desativar Usuário",
    description:
      "A conta deixa de entrar e suas sessões terminam. O que ela registrou continua apontando para ela.",
    roles: admins,
    responses: {
      default: "Usuário desativado com sucesso.",
      422: "Id inválido.",
    },
    run: bind(DeactivateUser, ({ params: { id } }, { user }) => ({
      id,
      requesterId: user.sub,
    })),
  },
  reactivateUser: {
    summary: "Reativar Usuário",
    description: "A conta volta a entrar.",
    roles: admins,
    responses: {
      default: "Usuário reativado com sucesso.",
      422: "Id inválido.",
    },
    run: bind(ReactivateUser, ({ params: { id } }) => ({ id })),
  },
});
