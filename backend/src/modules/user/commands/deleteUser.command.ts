import {
  Command,
  FPF,
  injectable,
  orFail,
  perform,
  publishRTE,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { AccessVersions } from "@elvis8899/kit-server/sessions";
import { Resource } from "@library/contracts";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userDeleted } from "@modules/user/domain/events/userDeleted.event";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { changedRTE } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class DeleteUser extends Command(Input) {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly accessVersions: AccessVersions,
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

      //Delete entity; its access tokens are refused from the next request
      RTE.tap((user) => perform(this.userRepository).deleteById(user.id)),
      RTE.tap((user) => perform(this.accessVersions).changed([user.id])),

      RTE.tap(publishRTE(userDeleted)),
      RTE.tap(() => changedRTE({ resource: Resource.Users })),
      RTE.asUnit,
    );
  }
}
injectable(DeleteUser, [UserRepository, AccessVersions]);
