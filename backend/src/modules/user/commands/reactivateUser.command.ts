import {
  Clock,
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  publishRTE,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { Resource } from "@library/contracts";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userReactivated } from "@modules/user/domain/events/userReactivated.event";
import { reactivateUser } from "@modules/user/domain/user.entity";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class ReactivateUser extends Command(Input) {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly clock: Clock,
  ) {
    super();
  }

  protected logged(command: z.input<typeof Input>): unknown {
    return command.id;
  }

  protected pipeline(command: Input) {
    return FPF.pipe(
      //Validate User exists
      orFail(
        perform(this.userRepository).findById(command.id),
        userNotFoundException,
      ),
      RTE.map(reactivateUser(this.clock.now())),

      //Store the state alone, as deactivating does
      RTE.tap((user) =>
        perform(this.userRepository).reactivate({
          userId: user.id,
          at: user.updatedAt,
        }),
      ),

      RTE.tap(publishRTE(userReactivated)),
      RTE.tap((user) => changedRTE({ resource: Resource.Users, key: user.id })),
      RTE.asUnit,
    );
  }
}
injectable(ReactivateUser, [UserRepository, Clock]);
