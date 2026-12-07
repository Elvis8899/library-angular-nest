import { inject } from "@angular/core";
import {
  ActivatedRouteSnapshot,
  CanActivateChildFn,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from "@angular/router";
import { defaultRolePage } from "@app/layouts/components/sidebar/navMenuItems";
import { PERMISSIONS, ROLE } from "@app/models/credentials.entity";
import { CredentialsService } from "@app/services/credentials.service";
import { UserRole } from "@library/contracts";

const accountRoles: readonly ROLE[] = Object.values(UserRole);

/**
 * Lets a route open when the account has its `roles` and its `permissions`
 * (the route's data). A refusal never goes to a page no route serves (the
 * layout's `**` would run this guard again, forever): a session with one of
 * the API's roles goes to its role's home (`defaultRolePage`), still logged
 * in; a session without one, or one its own home refuses, ends and goes to
 * the login, which brings the account back to what it asked for.
 */
export const permissionGuard: CanActivateFn & CanActivateChildFn = (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
) => {
  const credentialsService = inject(CredentialsService);

  const requiredRoles = route.data?.["roles"] as ROLE[] | undefined;
  const requiredPermissions = route.data?.["permissions"] as
    PERMISSIONS[] | undefined;
  const allowed =
    (!requiredRoles?.length || credentialsService.hasRole(requiredRoles)) &&
    credentialsService.hasPermission(requiredPermissions);
  return allowed || refused(inject(Router), credentialsService, state.url);
};

function refused(
  router: Router,
  credentials: CredentialsService,
  url: string,
): UrlTree {
  const role = credentials.getRole();
  const home = defaultRolePage(role);
  // A home may redirect (/books to /books/list): the navigation began there
  const initial = router.currentNavigation()?.initialUrl;
  const asked = [url, initial && router.serializeUrl(initial)].map(
    (address) => address?.split(/[?#]/)[0],
  );
  if (
    credentials.isAuthenticated() &&
    accountRoles.includes(role) &&
    !asked.includes(home)
  ) {
    return router.parseUrl(home);
  }
  // No usable session: ended, so the login page (alreadyLoggedCheckGuard)
  // doesn't send it back
  credentials.clearCredentials();
  return router.createUrlTree(["/login"], { queryParams: { redirect: url } });
}
