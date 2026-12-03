import { BoundRoute, FPF } from "@elvis8899/kit-server";
import { UserRole } from "@library/contracts";
import { rolesCheck } from "@modules/auth/checks/roles.check";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";
import { FastifyRequest } from "fastify";

// A request from a user of the role, to a route taking the roles
const checked = (role: string, roles?: UserRole[]) => () => {
  void rolesCheck.check(
    FPF.unsafeCoerce<{ user: Partial<RequestJWTPayload> }, FastifyRequest>({
      user: { role: FPF.unsafeCoerce(role) },
    }),
    FPF.unsafeCoerce<object, BoundRoute>({ binding: { roles } }),
  );
};

describe("[Unit] rolesCheck", () => {
  it("Should let anyone call a route naming no roles", () => {
    expect(checked(UserRole.Client)).not.toThrow();
  });

  it("Should let a user holding one of the route's roles call it", () => {
    expect(
      checked(UserRole.Client, [UserRole.Admin, UserRole.Client]),
    ).not.toThrow();
  });

  it("Should refuse anyone else with a 403 without a code", () => {
    expect(checked(UserRole.Client, [UserRole.Admin])).toThrow(
      expect.objectContaining({
        status: 403,
        body: {
          message: "Forbidden resource",
          error: "Forbidden",
          statusCode: 403,
        },
      }),
    );
  });
});
