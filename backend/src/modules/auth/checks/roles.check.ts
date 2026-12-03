import { forbidden, RouteCheck } from "@elvis8899/kit-server";
import "@modules/auth/checks/bindingOptions";

/**
 * A route's roles (its binding's `roles`): an account holding none of them
 * is refused with a 403 without a code. A route naming none takes every
 * logged-in account.
 */
export const rolesCheck: RouteCheck = {
  check: (request, { binding: { roles } }) => {
    if (roles && !roles.includes(request.user.role)) throw forbidden();
  },
};
