import { type AnyRoute, route } from "@elvis8899/kit-routes";
import type { FastifyRequest } from "fastify";
import { FPF } from "../application/monads.js";
import type { Binding, BoundRoute, RouteCheck } from "../http/bindRoutes.js";
import { HttpError } from "../http/httpError.js";

/** A bound route for a check to read, its binding's fields given:
 * `boundRoute({ roles: [Role.Admin] })`. Its use case never runs. */
export const boundRoute = (
  binding: Partial<Binding<AnyRoute>> = {},
  contractRoute: AnyRoute = route.get("probe", {}),
): BoundRoute => ({
  name: "probe",
  tag: "Probe",
  route: contractRoute,
  binding: {
    summary: "Probe",
    run: {
      options: [],
      choose: () => {
        throw new Error("A check's spec runs no use case");
      },
    },
    ...binding,
  },
});

/** A request as a route's checks get it: no parameters or headers but
 * those given, and the user a check set (a token's claims). */
export const checkedRequest = (request: {
  user?: object;
  params?: Record<string, string | undefined>;
  headers?: Record<string, string>;
}): FastifyRequest => FPF.unsafeCoerce({ params: {}, headers: {}, ...request });

/** Whether the check lets the request through: false when it refuses as a
 * check does, with a 403 without a code (any other refusal is thrown). */
export const passes = async (
  check: RouteCheck,
  request: FastifyRequest,
  bound: BoundRoute = boundRoute(),
): Promise<boolean> => {
  try {
    await check.check(request, bound);
    return true;
  } catch (error) {
    if (error instanceof HttpError && error.status === 403) return false;
    throw error;
  }
};
