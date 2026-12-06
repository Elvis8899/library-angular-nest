import { Sent, UserResponse as UserResponseContract } from "@library/contracts";
import { User } from "@modules/user/domain/user.entity";

/** A user as the API answers it. */
export type UserResponse = Sent<typeof UserResponseContract>;

/** A user as the API answers it: never the password or the versions. */
export const toUserResponse = ({
  password: _password,
  tokenVersion: _tokenVersion,
  accessVersion: _accessVersion,
  ...user
}: User): UserResponse => user;
