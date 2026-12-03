import {
  FPF,
  injectable,
  orFail,
  perform,
  Query,
  RTE,
  UUID,
} from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { userNotFoundException } from "@modules/user/domain/user.errors";
import { toUserResponse, UserResponse } from "@modules/user/domain/userViews";
import { z } from "zod";

const Input = z.object({ id: UUID });
type Input = z.output<typeof Input>;

export class GetUserByIdQuery extends Query(Input)<UserResponse> {
  constructor(private readonly userRepository: UserRepository) {
    super();
  }

  protected pipeline({ id }: Input) {
    return FPF.pipe(
      orFail(perform(this.userRepository).findById(id), userNotFoundException),
      RTE.map(toUserResponse),
    );
  }
}
injectable(GetUserByIdQuery, [UserRepository]);
