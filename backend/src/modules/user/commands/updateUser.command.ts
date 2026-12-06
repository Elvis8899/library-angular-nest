import {
  allRTE,
  Clock,
  Command,
  FPF,
  injectable,
  O,
  orConflict,
  orFail,
  perform,
  publishRTE,
  RTE,
  T,
  UUID,
} from "@elvis8899/kit-server";
import { AccessVersions } from "@elvis8899/kit-server/sessions";
import { Resource } from "@library/contracts";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userUpdated } from "@modules/user/domain/events/userUpdated.event";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import {
  changesAccess,
  changeUserDetails,
  endsSessions,
  UserChangesInput,
} from "@modules/user/domain/user.entity";
import {
  userCPFAlreadyExistsException,
  userEmailAlreadyExistsException,
  userNotFoundException,
} from "@modules/user/domain/user.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ id: UUID, changes: UserChangesInput });
type Input = z.output<typeof Input>;

export class UpdateUser extends Command(Input) {
  constructor(
    private readonly clock: Clock,
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly accessVersions: AccessVersions,
  ) {
    super();
  }

  protected logged({ id, changes }: z.input<typeof Input>) {
    const { password: _, ...logged } = changes;
    return { id, ...logged };
  }

  protected pipeline(command: Input) {
    return FPF.pipe(
      RTE.right(command),

      //Validate User exists
      RTE.bind("before", ({ id }) =>
        orFail(
          perform(this.userRepository).findById(id),
          userNotFoundException,
        ),
      ),

      //Check cpf and email unicity among the other users
      RTE.tap(({ id, changes }) =>
        allRTE({
          cpf: orConflict(
            perform(this.userRepository).findByCPF(changes.cpf),
            userCPFAlreadyExistsException,
            (found) => found.id !== id,
          ),
          email: orConflict(
            perform(this.userRepository).findByEmail(changes.email),
            userEmailAlreadyExistsException,
            (found) => found.id !== id,
          ),
        }),
      ),

      //Hash the new password, if any, and apply the changes
      RTE.bind("password", ({ changes }) =>
        RTE.fromTask(
          FPF.pipe(
            O.fromNullable(changes.password),
            O.traverse(T.ApplicativePar)(
              (password) => () => this.passwordHasher.hash(password),
            ),
          ),
        ),
      ),
      RTE.let("after", ({ before, changes, password }) =>
        changeUserDetails(changes, password, this.clock.now())(before),
      ),

      //Store entity
      RTE.tap(({ after }) => perform(this.userRepository).save(after)),

      //A new password ends the sessions; a change of what the tokens say
      //(the email, the role) has them refreshed, the user staying logged in.
      //Either way the user's open sockets close (AccessVersions)
      RTE.tap(({ before, after }) =>
        endsSessions(before, after)
          ? FPF.pipe(
              perform(this.userRepository).endSessions(after.id),
              RTE.chain(() => perform(this.accessVersions).ended([after.id])),
            )
          : changesAccess(before, after)
            ? FPF.pipe(
                perform(this.userRepository).outdateAccess(after.id),
                RTE.chain(() =>
                  perform(this.accessVersions).changed([after.id]),
                ),
              )
            : RTE.right(undefined),
      ),

      RTE.map(({ after }) => after),
      RTE.tap(publishRTE(userUpdated)),
      RTE.tap((user) => changedRTE({ resource: Resource.Users, key: user.id })),
      RTE.asUnit,
    );
  }
}
injectable(UpdateUser, [Clock, UserRepository, PasswordHasher, AccessVersions]);
