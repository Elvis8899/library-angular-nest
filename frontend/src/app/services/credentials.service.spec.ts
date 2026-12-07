import { computed } from "@angular/core";
import { Credentials, PERMISSIONS, ROLE } from "@app/models/credentials.entity";
import { CredentialsService } from "@app/services/credentials.service";
import {
  createServiceFactory,
  SpectatorService,
} from "@elvis8899/kit-angular-testing";

describe("AuthService", () => {
  const credential: Credentials = {
    accessToken: "string",
    refreshToken: "string",
    user: {
      id: "id",
      name: "name",
      email: "email",
      role: ROLE.ADMIN,
    },
  };
  //
  let spectator: SpectatorService<CredentialsService>;
  const createService = createServiceFactory({
    service: CredentialsService,
    mocks: [],
  });

  beforeEach(() => {
    spectator = createService();
    spectator.service.clearCredentials();
  });

  it("should save credentials", () => {
    // When saving the credentials
    spectator.service.setCredentials(credential);
    expect(spectator.service.credentials).toEqual(credential);
  });

  it("should save credentials", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.credentials).toEqual(credential);
  });

  it("Should update what reads the credentials when they change", () => {
    // Arrange
    const userName = computed(
      () => spectator.service.credentials?.user.name ?? "",
    );
    expect(userName()).toBe("");
    // Act: another tab logs in
    localStorage.setItem("credentials", JSON.stringify(credential));
    window.dispatchEvent(new StorageEvent("storage", { key: "credentials" }));
    // Assert
    expect(userName()).toBe(credential.user.name);
  });

  it("should load credentials saved by another tab", () => {
    // When another tab saves credentials
    localStorage.setItem("credentials", JSON.stringify(credential));
    window.dispatchEvent(new StorageEvent("storage", { key: "credentials" }));

    expect(spectator.service.credentials).toEqual(credential);
  });

  // Another app's login on the same address, or an old version's: as a
  // session, the guards sent it between the layout and /unauthorized forever
  it.each([
    [
      "an unknown role",
      { ...credential, user: { ...credential.user, role: "teacher" } },
    ],
    [
      "the guest's role",
      { ...credential, user: { ...credential.user, role: ROLE.GUEST } },
    ],
    ["no user", { accessToken: "string" }],
    ["no token", { user: credential.user }],
    ["null", null],
  ])("should drop stored credentials with %s", (_, stored) => {
    // Arrange
    localStorage.setItem("credentials", JSON.stringify(stored));
    sessionStorage.setItem("credentials", JSON.stringify(stored));
    // Act
    spectator.service.refresh();
    // Assert
    expect(spectator.service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem("credentials")).toBeNull();
    expect(sessionStorage.getItem("credentials")).toBeNull();
  });

  it("should drop stored credentials that aren't JSON", () => {
    localStorage.setItem("credentials", "{");

    spectator.service.refresh();

    expect(spectator.service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem("credentials")).toBeNull();
  });

  it("should keep a session stored by this app", () => {
    sessionStorage.setItem("credentials", JSON.stringify(credential));

    spectator.service.refresh();

    expect(spectator.service.credentials).toEqual(credential);
  });

  it("should forget credentials when another tab clears the storage", () => {
    spectator.service.setCredentials(credential);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));

    expect(spectator.service.credentials).toBeNull();
  });

  it("should ignore other storage changes", () => {
    spectator.service.setCredentials(credential);
    localStorage.removeItem("credentials");
    window.dispatchEvent(new StorageEvent("storage", { key: "other" }));

    expect(spectator.service.credentials).toEqual(credential);
  });

  it("should clear credentials", () => {
    spectator.service.setCredentials(credential);
    spectator.service.clearCredentials();
    expect(spectator.service.credentials).toBeNull();
  });

  it("isAdmin should return false if not authenticated", () => {
    expect(spectator.service.isAdmin()).toBe(false);
  });

  it("isAdmin should return true if authenticated as admin", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.isAdmin()).toBe(true);
  });

  it("isAdmin should return false if authenticated as client", () => {
    const credential = {
      accessToken: "string",
      refreshToken: "string",
      user: {
        id: "id",
        name: "name",
        email: "email",
        role: ROLE.CLIENT,
      },
    };
    spectator.service.setCredentials(credential);
    expect(spectator.service.isAdmin()).toBe(false);
  });

  it("isAuthenticated should return false if not authenticated", () => {
    expect(spectator.service.isAuthenticated()).toBe(false);
  });

  it("isAuthenticated should return true if authenticated", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.isAuthenticated()).toBe(true);
  });

  it("userId should return user id", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.userId()).toBe(credential.user.id);
  });

  it("userId should return user '' if not authenticated", () => {
    expect(spectator.service.userId()).toBe("");
  });

  it("setCredentials with null should clear credentials after authenticated", () => {
    spectator.service.setCredentials(credential);
    spectator.service.setCredentials(undefined);
    expect(spectator.service.credentials).toBeNull();
  });

  it("hasRole should return true if authenticated and user has admin role", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.hasRole([ROLE.ADMIN])).toBe(true);
  });

  it("hasRole should return false if not authenticated", () => {
    expect(spectator.service.hasRole([ROLE.ADMIN])).toBe(false);
  });

  it("hasRole should return true if no roles are needed", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.hasRole([])).toBe(true);
  });

  it("hasRole should return true if no user has at least 1 roleneeded", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.hasRole()).toBe(true);
  });

  it("hasPermission should return false if not authenticated", () => {
    expect(spectator.service.hasPermission([PERMISSIONS.CREATE_USER])).toBe(
      false,
    );
  });

  it("hasPermission should return true if authenticated and user has admin role", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.hasPermission([PERMISSIONS.CREATE_USER])).toBe(
      true,
    );
  });

  it("hasPermission should return true if no permissions are needed", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.hasPermission()).toBe(true);
  });

  it("getRole should return role if authenticated", () => {
    spectator.service.setCredentials(credential);
    expect(spectator.service.getRole()).toBe(ROLE.ADMIN);
  });
  it("getRole should return guest if not authenticated", () => {
    expect(spectator.service.getRole()).toBe(ROLE.GUEST);
  });

  it("session storage credentials should be preffered ove local storage", () => {
    const newCredential = { ...credential, accessToken: "new" };
    spectator.service.setCredentials(credential, false);
    expect(spectator.service.credentials).toEqual(credential);
    spectator.service.setCredentials(newCredential, true);
    expect(spectator.service.credentials).toEqual(newCredential);
    spectator.service.refresh();
    expect(spectator.service.credentials).toEqual(credential);
  });
});
