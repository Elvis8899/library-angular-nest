import { FakeUserRepository } from "@modules/user/database/fakeUser.repository";
import { RealUserRepository } from "@modules/user/database/realUser.repository";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { portBinding } from "@shared/utils/database/portBinding";

/** UserRepository's adapters (`portBinding.ts`). */
export const userPorts = portBinding({
  port: UserRepository,
  real: RealUserRepository,
  fake: FakeUserRepository,
});
