import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from "@angular/router";
import { defaultRolePage } from "@app/layouts/components/sidebar/navMenuItems";
import { PERMISSIONS, ROLE } from "@app/models/credentials.entity";
import { CredentialsService } from "@app/services/credentials.service";
import { permissionGuard } from "@app/shared/guards/permission.guard";
import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";

describe("PermissionGuard", () => {
  let spectator: SpectatorInjectionContext;
  const home = new UrlTree();
  const login = new UrlTree();
  // Where the navigation began (a redirect's first address)
  const initial = new UrlTree();
  let initialUrl: string | undefined;
  // currentNavigation is a signal, which an automatic mock leaves out
  const router = {
    parseUrl: vi.fn(() => home),
    createUrlTree: vi.fn(() => login),
    currentNavigation: () =>
      initialUrl === undefined ? null : { initialUrl: initial },
    serializeUrl: (tree: UrlTree) => (tree === initial ? initialUrl : ""),
  };
  const createContext = createInjectionContextFactory({
    mocks: [ActivatedRouteSnapshot, RouterStateSnapshot, CredentialsService],
    providers: [{ provide: Router, useValue: router }],
  });

  beforeEach(() => {
    initialUrl = undefined;
    router.parseUrl.mockClear();
    router.createUrlTree.mockClear();
    spectator = createContext();
    const credentialsService = spectator.inject(CredentialsService);
    credentialsService.isAuthenticated.mockReturnValue(true);
    credentialsService.getRole.mockReturnValue(ROLE.ADMIN);
    spectator.inject(RouterStateSnapshot).url = "/audit?x=1";
  });

  const run = () =>
    spectator.runInInjectionContext(() =>
      permissionGuard(
        spectator.inject(ActivatedRouteSnapshot),
        spectator.inject(RouterStateSnapshot),
      ),
    );

  it("should return true no role or permission needed", () => {
    const credentialsService = spectator.inject(CredentialsService);
    credentialsService.hasPermission.mockReturnValueOnce(true);

    expect(run()).toBe(true);
    expect(credentialsService.hasRole).not.toHaveBeenCalled();
  });

  it("should return true if user has roles and permissions", () => {
    spectator.inject(ActivatedRouteSnapshot).data = {
      roles: [ROLE.ADMIN],
      permissions: [PERMISSIONS.CREATE_USER],
    };
    const credentialsService = spectator.inject(CredentialsService);
    credentialsService.hasRole.mockReturnValueOnce(true);
    credentialsService.hasPermission.mockReturnValueOnce(true);

    expect(run()).toBe(true);
  });

  it("should send a role to its home from what it can't open", () => {
    spectator.inject(ActivatedRouteSnapshot).data = { roles: [ROLE.CLIENT] };
    const credentialsService = spectator.inject(CredentialsService);
    credentialsService.hasRole.mockReturnValueOnce(false);

    expect(run()).toBe(home);
    expect(router.parseUrl).toHaveBeenCalledWith(defaultRolePage(ROLE.ADMIN));
    expect(credentialsService.clearCredentials).not.toHaveBeenCalled();
  });

  it("should send a role to its home without the permissions", () => {
    spectator.inject(ActivatedRouteSnapshot).data = {
      roles: [ROLE.CLIENT],
      permissions: [PERMISSIONS.CREATE_USER],
    };
    const credentialsService = spectator.inject(CredentialsService);
    credentialsService.hasRole.mockReturnValueOnce(true);
    credentialsService.hasPermission.mockReturnValueOnce(false);

    expect(run()).toBe(home);
  });

  it.each([
    ["no session", false, ROLE.GUEST, "/audit?x=1", undefined],
    ["a role that isn't the API's", true, ROLE.GUEST, "/audit?x=1", undefined],
    // Sent home, it would be refused there again
    ["its home refusing it", true, ROLE.ADMIN, "/users?x=1", undefined],
    // A home that redirects (/users to /users/list): refused where it led
    [
      "its home's redirect refusing it",
      true,
      ROLE.ADMIN,
      "/users/list",
      "/users",
    ],
  ])(
    "should end the session and go to the login with %s",
    (_, authenticated, role, url, began) => {
      spectator.inject(ActivatedRouteSnapshot).data = { roles: [ROLE.CLIENT] };
      spectator.inject(RouterStateSnapshot).url = url;
      initialUrl = began;
      const credentialsService = spectator.inject(CredentialsService);
      credentialsService.isAuthenticated.mockReturnValue(authenticated);
      credentialsService.getRole.mockReturnValue(role);
      credentialsService.hasRole.mockReturnValueOnce(false);

      expect(run()).toBe(login);
      expect(credentialsService.clearCredentials).toHaveBeenCalled();
      expect(router.createUrlTree).toHaveBeenCalledWith(["/login"], {
        queryParams: { redirect: url },
      });
    },
  );
});
