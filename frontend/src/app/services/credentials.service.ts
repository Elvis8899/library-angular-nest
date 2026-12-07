import { Injectable, signal } from "@angular/core";
import {
  Credentials,
  PERMISSIONS,
  ROLE,
  appPermissionsSetting,
} from "@app/models/credentials.entity";
import { UserRole } from "@library/contracts";

const credentialsKey = "credentials";

const roles: readonly string[] = Object.values(UserRole);

/** Stored credentials, when they are a login's answer with one of the
 * API's roles. */
function readable(saved: string): Credentials | null {
  try {
    const credentials = JSON.parse(saved) as Partial<Credentials> | null;
    return typeof credentials?.accessToken === "string" &&
      roles.includes(credentials.user?.role ?? "")
      ? (credentials as Credentials)
      : null;
  } catch {
    return null;
  }
}

/**
 * Provides storage for authentication credentials.
 * The Credentials interface should be replaced with proper implementation.
 */
@Injectable({
  providedIn: "root",
})
export class CredentialsService {
  // A signal, so templates and computeds reading the user update when it
  // changes, also from another tab
  private readonly _credentials = signal<Credentials | null>(null);
  constructor() {
    this.refresh();
    // Another tab logged in, refreshed the tokens or logged out: refresh
    // tokens are single-use, so this tab must not keep using an old one
    window.addEventListener("storage", (event) => {
      if (event.key === credentialsKey || event.key === null) {
        this.refresh();
      }
    });
  }

  refresh() {
    this._credentials.set(
      this.getSavedCredentials(false) ?? this.getSavedCredentials(),
    );
  }

  getSavedCredentials(remember = true): Credentials | null {
    const storage = remember ? localStorage : sessionStorage;
    const savedCredentials = storage.getItem(credentialsKey);
    if (!savedCredentials) {
      return null;
    }
    const credentials = readable(savedCredentials);
    // Not this app's login (another app on the same address, an old
    // version's): as a session, its role would pass no guard, and the
    // guards would send each other the account forever
    if (!credentials) {
      storage.removeItem(credentialsKey);
    }
    return credentials;
  }

  clearCredentials() {
    this._credentials.set(null);
    sessionStorage.removeItem(credentialsKey);
    localStorage.removeItem(credentialsKey);
  }

  /**
   * Gets the user credentials.
   * @return The user credentials or null if the user is not authenticated.
   */
  get credentials(): Credentials | null {
    return this._credentials();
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
   * Sets the user credentials.
   * The credentials may be persisted across sessions by setting the `remember` parameter to true.
   * Otherwise, the credentials are only persisted for the current session.
   * @param credentials The user credentials.
   * @param remember True to remember credentials across sessions.
   */
  setCredentials(credentials?: Credentials, remember = true) {
    if (!credentials) {
      this.clearCredentials();
      return;
    }
    this._credentials.set(credentials);
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(credentialsKey, JSON.stringify(credentials));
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
