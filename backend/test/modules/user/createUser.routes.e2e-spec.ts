import { FPF } from "@elvis8899/kit-server";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
const userBuilder = new UserBuilder(1);

const e2e = useE2eApp({
  authCheck: new MockAuthCheckBuilder(),
  resetEachTest: true,
});

beforeEach(() => {
  userBuilder.reset();
});

describe("[e2e] POST /v1/users", () => {
  it("Should respond 201 for a valid user", async () => {
    const user = userBuilder.withName("Test").buildCreateDTO();

    await expect(
      e2e.api.post("users", { body: user }),
    ).resolves.toBeUndefined();
  });

  it.each([
    { invalid: "an empty name", user: () => userBuilder.withName("") },
    {
      invalid: "a name that isn't a string",
      user: () => userBuilder.withName(FPF.unsafeCoerce(1)),
    },
    { invalid: "a short cpf", user: () => userBuilder.withCPF("12312") },
    {
      invalid: "a cpf with wrong check digits",
      user: () => userBuilder.withCPF("12345678901"),
    },
  ])("Should respond 422 for $invalid", async ({ user }) => {
    expect(
      await e2e.refusal.post("users", { body: user().buildCreateDTO() }),
    ).toEqual({ status: HttpStatus.UNPROCESSABLE_ENTITY });
  });

  it("Should respond 409 for two users with same cpf", async () => {
    const user = userBuilder.buildCreateDTO();
    await e2e.api.post("users", { body: user });
    const sameCpf = { ...user, email: "outro@example.com" };

    expect(await e2e.refusal.post("users", { body: sameCpf })).toEqual({
      status: HttpStatus.CONFLICT,
      code: "user.cpfTaken",
    });
  });
});
