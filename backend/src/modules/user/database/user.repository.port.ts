import { O, TE } from "@elvis8899/kit-server";
import { User } from "@modules/user/domain/user.entity";
import {
  Paginated,
  RepositoryDefaultPort,
} from "@shared/utils/database/repository.port";
import { PaginatedQueryParams } from "@shared/utils/domain/query.base";

export abstract class UserRepository implements RepositoryDefaultPort<User> {
  findById!: (id: string) => TE.TaskEither<Error, O.Option<User>>;
  /** The users with these ids; missing ones are left out. */
  findByIds!: (ids: readonly string[]) => TE.TaskEither<Error, User[]>;
  findByEmail!: (email: string) => TE.TaskEither<Error, O.Option<User>>;
  findByCPF!: (cpf: string) => TE.TaskEither<Error, O.Option<User>>;
  findAll!: () => TE.TaskEither<Error, User[]>;
  findAllPaginated!: (
    params: PaginatedQueryParams,
  ) => TE.TaskEither<Error, Paginated<User>>;
  /** Atomically deletes the user, whose rentals cascade. Fails with
   * UserHasActiveRentalsException (lending example) if a rental is unfinished, since deleting
   * it would leave its book item rented, and UserNotFoundException if the
   * user doesn't exist. */
  deleteById!: (id: string) => TE.TaskEither<Error, void>;
  save!: (user: User) => TE.TaskEither<Error, void>;
  /** Records a login or session refresh; nothing for an unknown user. */
  recordAccess!: (access: {
    id: string;
    at: Date;
  }) => TE.TaskEither<Error, void>;
  /**
   * Ends the user's sessions: a new token version ends its refresh tokens,
   * a new access version outdates its access tokens, in one write. Nothing
   * for an unknown user. The caller then tells AccessVersions.
   */
  endSessions!: (userId: string) => TE.TaskEither<Error, void>;
  /** Outdates the user's access tokens (a new access version), which its
   * tabs refresh. Nothing for an unknown user. The caller then tells
   * AccessVersions. */
  outdateAccess!: (userId: string) => TE.TaskEither<Error, void>;
  /** Deactivates the account and ends its sessions, in one write; `save`
   * leaves `active` as stored, so an edit can't undo it. */
  deactivate!: (change: {
    userId: string;
    at: Date;
  }) => TE.TaskEither<Error, void>;
  reactivate!: (change: {
    userId: string;
    at: Date;
  }) => TE.TaskEither<Error, void>;
}
