import {
  allRTE,
  Clock,
  Command,
  FPF,
  injectable,
  orConflict,
  perform,
  publishRTE,
  RealUUIDGeneratorService,
  RTE,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userCreated } from "@modules/user/domain/events/userCreated.event";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import { NewUserInput, registerUser } from "@modules/user/domain/user.entity";
import {
  userCPFAlreadyExistsException,
  userEmailAlreadyExistsException,
} from "@modules/user/domain/user.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ user: NewUserInput });
type Input = z.output<typeof Input>;

export class CreateUser extends Command(Input) {
  constructor(
    private readonly clock: Clock,
    private readonly uuidGeneratorService: RealUUIDGeneratorService,
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {
    super();
  }

  protected logged({ user }: z.input<typeof Input>) {
    const { password: _, ...logged } = user;
    return logged;
  }

  protected pipeline({ user: input }: Input) {
    return FPF.pipe(
      //Check cpf and email unicity
      allRTE({
        cpf: orConflict(
          perform(this.userRepository).findByCPF(input.cpf),
          userCPFAlreadyExistsException,
        ),
        email: orConflict(
          perform(this.userRepository).findByEmail(input.email),
          userEmailAlreadyExistsException,
        ),
      }),

      //Hash the password and build the user
      RTE.chain(() =>
        RTE.fromTask(() => this.passwordHasher.hash(input.password)),
      ),
      RTE.map((password) =>
        registerUser(
          this.uuidGeneratorService.generateUUID(),
          input,
          password,
          this.clock.now(),
        ),
      ),

      //Store entity
      RTE.tap(perform(this.userRepository).save),

      RTE.tap(publishRTE(userCreated)),
      RTE.tap((user) => changedRTE({ resource: Resource.Users, key: user.id })),
      RTE.asUnit,
    );
  }
}
injectable(CreateUser, [
  Clock,
  RealUUIDGeneratorService,
  UserRepository,
  PasswordHasher,
]);
