import { FPF } from "@elvis8899/kit-server";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
const mockAuthGuard = new MockAuthCheckBuilder();

const e2e = useE2eApp({ authCheck: mockAuthGuard });

describe("[e2e] POST /v1/bookInfos", () => {
  it("Should respond 201 for a valid bookInfo", async () => {
    const bookInfo = new BookInfoBuilder(0).withName("Test").buildCreateDTO();
    const created = await e2e.api.post("bookInfos", { body: bookInfo });
    // Its id, for the cover
    expect(created.id).toEqual(expect.any(String));
  });

  it.each([
    { invalid: "an empty name", name: "" },
    {
      invalid: "a name that isn't a string",
      name: FPF.unsafeCoerce<number, string>(1),
    },
  ])("Should respond 422 for $invalid", async ({ name }) => {
    const bookInfo = new BookInfoBuilder(1).withName(name).buildCreateDTO();
    expect(await e2e.refusal.post("bookInfos", { body: bookInfo })).toEqual({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
    });
  });

  it("Should respond 403 for client role", async () => {
    mockAuthGuard.withRole(UserRoleEnum.Client);
    const bookInfo = new BookInfoBuilder(3).withName("Test").buildCreateDTO();
    const refusal = await e2e.refusal.post("bookInfos", { body: bookInfo });
    mockAuthGuard.reset();
    expect(refusal).toEqual({ status: HttpStatus.FORBIDDEN });
  });
});
