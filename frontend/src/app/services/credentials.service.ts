import { inject, Injectable } from "@angular/core";
import {
  appPermissionsSetting,
  Credentials,
  PERMISSIONS,
  ROLE,
} from "@app/models/credentials.entity";
import { ApiService, BrowserLogin } from "@elvis8899/kit-angular";
import { UserRole } from "@library/contracts";

const roles: readonly string[] = Object.values(UserRole);

/** The stored login as this app's: a login's answer with one of the API's
 * roles. Another app's on the same address, or an old version's, would pass
 * no guard, and the guards would send each other the account forever. */
const readCredentials = (stored: object): Credentials | null =>
  roles.includes((stored as Partial<Credentials>).user?.role ?? "")
    ? (stored as Credentials)
    : null;

/**
 * This browser's login (the kit's `BrowserLogin`: one for every tab, and
 * one refresh at a time) and what the screens ask of its account.
 */
@Injectable({
  providedIn: "root",
})
export class CredentialsService extends BrowserLogin<Credentials> {
  constructor() {
    super({
      read: readCredentials,
      accountOf: ({ user }) => user.id,
      refresh: (refreshToken) =>
        inject(ApiService).post(
          "refresh",
          { body: { refreshToken } },
          { headers: { noauth: "true" } },
        ),
    });
  }

  /**
   * Gets the user credentials.
   * @return The user credentials or null if the user is not authenticated.
   */
  get credentials(): Credentials | null {
    return this.current();
  }

  /**
   * Checks is the user is authenticated.
   * @return True if the user is authenticated.
   */
  isAuthenticated(): boolean {
    return !!this.credentials;
  }

  isAdmin(): boolean {
    return this.credentials?.user.role?.includes("admin") ?? false;
  }

  getRole(): ROLE {
    return this.credentials?.user.role || ROLE.GUEST;
  }

  userId(): string {
    return this.credentials?.user.id || "";
  }
  /**
   * The function `hasRole` checks if a user has any of the required roles based on their credentials.
   * @param {ROLE[]} requiredRoles - The `requiredRoles` parameter in the `hasRole` method is an array of
   * `ROLE` values that represent the roles that a user must have in order to pass the authorization
   * check. The method checks if the user's credentials contain any of the roles specified in the
   * `requiredRoles` array.
   * @returns The `hasRole` method is returning a boolean value. It checks if the user's credentials
   * contain any of the required roles specified in the `requiredRoles` array. If at least one of the
   * required roles matches with the user's roles, it returns `true`. Otherwise, it returns `false`.
   */
  hasRole(requiredRoles?: ROLE[]): boolean {
    if (!requiredRoles?.length) {
      return true;
    }
    const credentials = this.credentials;
    if (!credentials || !credentials.user.role) {
      return false;
    }
    // Check if any of the user's roles match the required roles
    return requiredRoles.some((role) => credentials.user.role.includes(role));
  }

  /**
   * The function `hasPermission` checks if a user has the required permission based on their roles and
   * application settings.
   * @param {PERMISSIONS} permission - The `permission` parameter represents the permission that needs to
   * be checked. This permission is typically a value from an enum or a set of predefined permissions in
   * your application.
   * @returns The `hasPermission` method returns a boolean value, either `true` or `false`, based on
   * whether the user has the specified permission or not.
   */
  hasPermission(permission?: PERMISSIONS[]): boolean {
    if (!permission?.length) {
      return true;
    }
    const role = this.credentials?.user?.role;
    if (!role || !appPermissionsSetting[role]) {
      return false;
    }
    const rolePermissions = appPermissionsSetting[role];
    return permission.every((p) => rolePermissions[p]);
  }
}
