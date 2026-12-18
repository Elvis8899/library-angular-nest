import { ApplicationRef } from "@angular/core";
import {
  type Event as RouterEvent,
  NavigationEnd,
  NavigationStart,
  Router,
} from "@angular/router";
import { SwUpdate, VersionEvent } from "@angular/service-worker";
import { LiveUpdatesService } from "@app/services/liveUpdates.service";
import { AppUpdateService } from "@app/services/update.service";
import { ptBR } from "@app/shared/i18n/translations/pt-BR";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  createServiceFactory,
  createSpyObject,
  SpectatorService,
  SpyObject,
} from "@elvis8899/kit-angular-testing";
import { NotificationService } from "@elvis8899/kit-angular/notifications";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { NEVER, Subject } from "rxjs";

Logger.level = LogLevel.Off;

const versionDetected: VersionEvent = {
  type: "VERSION_DETECTED",
  version: { hash: "1.0.1" },
};
const versionReady: VersionEvent = {
  type: "VERSION_READY",
  currentVersion: { hash: "1.0.0" },
  latestVersion: { hash: "1.0.1" },
};
const installationFailed: VersionEvent = {
  type: "VERSION_INSTALLATION_FAILED",
  version: { hash: "1.0.1" },
  error: "disk full",
};

describe("Update Service", () => {
  let spectator: SpectatorService<AppUpdateService>;
  let swSpy: SpyObject<SwUpdate>;
  let versionUpdates: Subject<VersionEvent>;
  let reloadPicked: Subject<void>;
  let reconnected: Subject<void>;
  let routerEvents: Subject<RouterEvent>;
  let navigations = 0;
  const navigateTo = (url: string) => {
    navigations += 1;
    routerEvents.next(new NavigationStart(navigations, url));
    routerEvents.next(new NavigationEnd(navigations, url, url));
  };

  const createService = createServiceFactory({
    service: AppUpdateService,
    providers: [
      provideTranslateService(),
      { provide: SwUpdate, useFactory: () => swSpy },
      {
        provide: LiveUpdatesService,
        useFactory: () => ({ reconnected }),
      },
      { provide: Router, useFactory: () => ({ events: routerEvents }) },
    ],
    mocks: [NotificationService],
  });

  const setup = (isEnabled = true) => {
    versionUpdates = new Subject<VersionEvent>();
    reconnected = new Subject<void>();
    routerEvents = new Subject<RouterEvent>();
    swSpy = createSpyObject(SwUpdate, { isEnabled, versionUpdates });
    swSpy.checkForUpdate.mockResolvedValue(false);
    swSpy.activateUpdate.mockResolvedValue(true);
    spectator = createService();

    reloadPicked = new Subject();
    const notifications = spectator.inject(NotificationService);
    notifications.persistent.mockReturnValue(reloadPicked);
    return notifications;
  };

  describe("Checking for updates", () => {
    it("Should check for updates once the app is stable", () => {
      setup();

      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(1);
    });

    it("Should check again every 30 minutes", () => {
      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      const minutes = 60 * 1000;
      setup();

      vi.advanceTimersByTime(30 * minutes - 1);
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(2);
    });

    it("Should check when the tab comes back into view, at most once a minute", () => {
      vi.useFakeTimers();
      const visibility = vi.spyOn(document, "visibilityState", "get");
      onTestFinished(() => {
        vi.useRealTimers();
        visibility.mockRestore();
      });
      const show = (state: DocumentVisibilityState) => {
        visibility.mockReturnValue(state);
        document.dispatchEvent(new Event("visibilitychange"));
      };
      setup();
      vi.advanceTimersByTime(60 * 1000);

      // Hidden: nothing to check
      show("hidden");
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(1);
      show("visible");
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(2);
      // Back again a moment later
      vi.advanceTimersByTime(30 * 1000);
      show("visible");
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(30 * 1000);
      show("visible");
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(3);
    });

    it("Should check when the socket reconnects, as every tab does after a deploy, at most once a minute", () => {
      vi.useFakeTimers();
      const visibility = vi.spyOn(document, "visibilityState", "get");
      onTestFinished(() => {
        vi.useRealTimers();
        visibility.mockRestore();
      });
      setup();
      vi.advanceTimersByTime(60 * 1000);
      visibility.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(2);

      // Right after the tab's own check: a deploy isn't held back by it
      reconnected.next();
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(3);
      // A socket that keeps dropping
      reconnected.next();
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(3);
      vi.advanceTimersByTime(60 * 1000);
      reconnected.next();
      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(4);
    });

    it("Should not check for updates when the service worker is disabled", () => {
      setup(false);

      expect(swSpy.checkForUpdate).not.toHaveBeenCalled();
    });

    it("Should keep running when checking for updates fails", async () => {
      setup();
      swSpy.checkForUpdate.mockRejectedValueOnce(new Error("offline"));

      await expect(spectator.service.updateCheck()).resolves.toBeUndefined();
    });

    it("Should report when an update was found", async () => {
      setup();
      swSpy.checkForUpdate.mockResolvedValueOnce(true);

      await spectator.service.updateCheck();

      expect(swSpy.checkForUpdate).toHaveBeenCalledTimes(2);
    });
  });

  describe("Version events", () => {
    it("Should not show the update alert while a new version is downloading", () => {
      const notifications = setup();

      versionUpdates.next(versionDetected);

      expect(notifications.persistent).not.toHaveBeenCalled();
    });

    it("Should not show the update alert when the installation failed", () => {
      const notifications = setup();

      versionUpdates.next(installationFailed);

      expect(notifications.persistent).not.toHaveBeenCalled();
    });

    it("Should show the update alert when a new version is ready", () => {
      const notifications = setup();

      versionUpdates.next(versionReady);

      expect(notifications.persistent).toHaveBeenCalledExactlyOnceWith(
        "update.available",
        "update.reload",
      );
    });

    it("Should offer the update only once", () => {
      const notifications = setup();

      versionUpdates.next(versionReady);
      versionUpdates.next(versionReady);

      expect(notifications.persistent).toHaveBeenCalledOnce();
    });
  });

  describe("Dismissing the update alert", () => {
    it("Should activate the update and reload when the user picks Reload", async () => {
      setup();
      const reloadSpy = vi
        .spyOn(spectator.service, "reloadPage")
        .mockImplementation(() => undefined);
      versionUpdates.next(versionReady);

      reloadPicked.next();
      await vi.waitFor(() => expect(reloadSpy).toHaveBeenCalledOnce());

      expect(swSpy.activateUpdate).toHaveBeenCalledOnce();
    });
  });

  describe("Moving to another screen", () => {
    const setupReload = () => {
      setup();
      return vi
        .spyOn(spectator.service, "reloadPage")
        .mockImplementation(() => undefined);
    };

    it("Should load the ready version when the user moves to another screen", async () => {
      const reloadSpy = setupReload();
      navigateTo("/dashboard");
      versionUpdates.next(versionReady);

      navigateTo("/yard");
      await vi.waitFor(() => expect(reloadSpy).toHaveBeenCalledOnce());

      expect(swSpy.activateUpdate).toHaveBeenCalledOnce();
    });

    it("Should not reload when no version is ready", async () => {
      const reloadSpy = setupReload();
      navigateTo("/dashboard");

      navigateTo("/yard");
      await Promise.resolve();

      expect(swSpy.activateUpdate).not.toHaveBeenCalled();
      expect(reloadSpy).not.toHaveBeenCalled();
    });

    it("Should not reload when only the query string or fragment changes", async () => {
      const reloadSpy = setupReload();
      navigateTo("/purchasing/requisitions?area=a");
      versionUpdates.next(versionReady);

      navigateTo("/purchasing/requisitions?area=b");
      navigateTo("/purchasing/requisitions?area=b#line");
      await Promise.resolve();

      expect(swSpy.activateUpdate).not.toHaveBeenCalled();
      expect(reloadSpy).not.toHaveBeenCalled();
    });

    it("Should apply the update once, though the user keeps moving while it activates", async () => {
      const reloadSpy = setupReload();
      navigateTo("/dashboard");
      versionUpdates.next(versionReady);

      navigateTo("/yard");
      navigateTo("/wood");
      reloadPicked.next();
      await vi.waitFor(() => expect(reloadSpy).toHaveBeenCalledOnce());

      expect(swSpy.activateUpdate).toHaveBeenCalledOnce();
    });
  });
});

describe("Update alert", () => {
  const versionUpdates = new Subject<VersionEvent>();
  const swSpy = createSpyObject(SwUpdate, { isEnabled: false, versionUpdates });
  const createService = createServiceFactory({
    service: AppUpdateService,
    providers: [
      provideTranslateService(),
      { provide: SwUpdate, useValue: swSpy },
      { provide: LiveUpdatesService, useValue: { reconnected: NEVER } },
    ],
  });

  it("Should offer the update in the current language, and reload on its action", async () => {
    // Arrange
    swSpy.activateUpdate.mockResolvedValue(true);
    const spectator = createService();
    const translate = spectator.inject(TranslateService);
    translate.setTranslation("pt-BR", ptBR);
    translate.use("pt-BR");
    const reloadSpy = vi
      .spyOn(spectator.service, "reloadPage")
      .mockImplementation(() => undefined);
    await spectator.inject(NotificationService).ready;
    // Act
    versionUpdates.next(versionReady);
    spectator.inject(ApplicationRef).tick();
    // Assert: the real snackbar, in the overlay
    // The newest one: other specs' snackbars may still be animating out
    const all = document.querySelectorAll("mat-snack-bar-container");
    const snackBar = all.item(all.length - 1);
    expect(snackBar?.textContent).toContain("Uma nova versão está disponível.");
    expect(snackBar?.querySelector("button")?.textContent).toContain(
      "Atualizar",
    );
    // Act
    snackBar.querySelector("button")!.click();
    // Assert
    await vi.waitFor(() => expect(reloadSpy).toHaveBeenCalledOnce());
    expect(swSpy.activateUpdate).toHaveBeenCalledOnce();
  });
});
