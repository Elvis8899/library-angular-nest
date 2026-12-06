import { executeTask } from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";
const mockAuthGuard = new MockAuthCheckBuilder();

let userRepository: UserRepository;
const e2e = useE2eApp({ authCheck: mockAuthGuard, resetEachTest: true });

beforeAll(() => {
  userRepository = e2e.get(UserRepository);
});

describe("[e2e] GET /v1/users/:id", () => {
  const id = "00000000-0000-0000-0001-000000000000";

  it("Should respond 200 with the user, without its password", async () => {
    const user = new UserBuilder().withName("Test").build();
    await executeTask(userRepository.save(user));

    const [answer, response] = await Promise.all([
      e2e.api.get("users/:id", { params: { id: user.id } }),
      // As sent, before the contract reads it
      e2e.http().get(`/v1/users/${user.id}`),
    ]);
    expect(answer.id).toBe(user.id);
    expect(response.body).not.toHaveProperty("password");
  });

  it("Should respond 403 for client role", async () => {
    mockAuthGuard.withRole(UserRoleEnum.Client);
    const refusal = await e2e.refusal.get("users/:id", { params: { id } });
    mockAuthGuard.reset();
    expect(refusal).toEqual({ status: HttpStatus.FORBIDDEN });
  });

  it("Should respond 404 when user not found", async () => {
    expect(await e2e.refusal.get("users/:id", { params: { id } })).toEqual({
      status: HttpStatus.NOT_FOUND,
      code: "user.notFound",
    });
  });
});
