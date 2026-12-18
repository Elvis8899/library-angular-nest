import {
  FPF,
  injectable,
  PageRequestSchema,
  Paginated,
  perform,
  Query,
  RTE,
} from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { toUserResponse, UserResponse } from "@modules/user/domain/userViews";
import { z } from "zod";

export class PaginatedUsersQuery extends Query(PageRequestSchema)<
  Paginated<UserResponse>
> {
  constructor(private readonly userRepository: UserRepository) {
    super();
  }

  protected pipeline(page: z.output<typeof PageRequestSchema>) {
    return FPF.pipe(
      perform(this.userRepository).findAllPaginated(page),
      RTE.map(({ data, ...paging }) => ({
        ...paging,
        data: data.map(toUserResponse),
      })),
    );
  }
}
injectable(PaginatedUsersQuery, [UserRepository]);
