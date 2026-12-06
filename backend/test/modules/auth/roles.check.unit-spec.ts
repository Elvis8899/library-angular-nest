import {
  boundRoute,
  checkedRequest,
  passes,
} from "@elvis8899/kit-server/testing";
import { UserRole } from "@library/contracts";
import { rolesCheck } from "@modules/auth/checks/roles.check";

// A request from a user of the role, to a route taking the roles
const request = (role: UserRole) => checkedRequest({ user: { role } });

describe("[Unit] rolesCheck", () => {
  it("Should let anyone call a route naming no roles", async () => {
    expect(await passes(rolesCheck, request(UserRole.Client))).toBe(true);
  });

  it("Should let a user holding one of the route's roles call it", async () => {
    expect(
      await passes(
        rolesCheck,
        request(UserRole.Client),
        boundRoute({ roles: [UserRole.Admin, UserRole.Client] }),
      ),
    ).toBe(true);
  });

  it("Should refuse anyone else with a 403 without a code", async () => {
    const adminsOnly = boundRoute({ roles: [UserRole.Admin] });

    expect(await passes(rolesCheck, request(UserRole.Client), adminsOnly)).toBe(
      false,
    );
    await expect(
      Promise.resolve().then(() =>
        rolesCheck.check(request(UserRole.Client), adminsOnly),
      ),
    ).rejects.toMatchObject({
      status: 403,
      body: {
        message: "Forbidden resource",
        error: "Forbidden",
        statusCode: 403,
      },
    });
  });
});
