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
import { userDeactivated } from "@modules/user/domain/events/userDeactivated.event";
import { deactivateUser } from "@modules/user/domain/user.entity";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({
  id: UUID,
  // Who asks, who can't deactivate themselves
  requesterId: z.string(),
});
type Input = z.output<typeof Input>;

export class DeactivateUser extends Command(Input) {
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
      RTE.chainEitherK(deactivateUser(command.requesterId, this.clock.now())),

      //Store the state alone, ending the account's tokens in the same
      //write, so a concurrent edit neither undoes it nor is undone
      RTE.tap((user) =>
        perform(this.userRepository).deactivate({
          userId: user.id,
          at: user.updatedAt,
        }),
      ),

      RTE.tap(publishRTE(userDeactivated)),
      RTE.tap((user) => changedRTE({ resource: Resource.Users, key: user.id })),
      RTE.asUnit,
    );
  }
}
injectable(DeactivateUser, [UserRepository, Clock]);
