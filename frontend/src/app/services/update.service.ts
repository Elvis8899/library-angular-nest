import { DOCUMENT } from "@angular/common";
import { ApplicationRef, inject, Injectable } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { SwUpdate, VersionEvent } from "@angular/service-worker";
import { LiveUpdatesService } from "@app/services/liveUpdates.service";
import { Logger } from "@elvis8899/kit-angular";
import { NotificationService } from "@elvis8899/kit-angular/notifications";
import { concat, fromEvent, interval, merge } from "rxjs";
import { filter, first, map, pairwise, throttleTime } from "rxjs/operators";

const log = new Logger("AppUpdateService");

// A tab left open all day must not run an old
// frontend against a new API for long: it looks for a new version this
// often, and whenever it comes back into view
const checkEvery = 30 * 60 * 1000;
// But not more often than this, however often the user switches tabs or
// the socket drops
const minGap = 60 * 1000;

// A URL's screen, without its query string or fragment: a filter or a tab
// kept in the URL is still the same screen
const screenOf = (url: string): string => url.replace(/[?#].*$/, "");

/* The `AppUpdateService` is responsible for checking for app updates using a
service worker and displaying update alerts to the user. */
@Injectable({
  providedIn: "root",
})
export class AppUpdateService {
  private _isUpdateOffered = false;
  private _isUpdateReady = false;

  appRef = inject(ApplicationRef);
  private readonly _swUpdate = inject(SwUpdate);
  private readonly _notifications = inject(NotificationService);
  private readonly _document = inject(DOCUMENT);
  private readonly _liveUpdates = inject(LiveUpdatesService);
  private readonly _router = inject(Router);

  constructor() {
    log.info("Update service is running...");
    if (this._swUpdate?.isEnabled) {
      log.info("Service worker enabled");

      // Allow the app to stabilize first, before starting polling for updates.
      const appIsStable$ = this.appRef.isStable.pipe(
        first((isStable) => isStable),
      );
      const regularly$ = concat(appIsStable$, interval(checkEvery));
      const backInView$ = fromEvent(this._document, "visibilitychange").pipe(
        filter(() => this._document.visibilityState === "visible"),
      );

      // A deploy restarts nginx, so every open tab's socket reconnects as
      // the new version starts being served: each checks then, without
      // waiting for its next check. Throttled apart, so a check the user
      // just set off by switching tabs doesn't swallow it
      const reconnected$ = this._liveUpdates.reconnected.pipe(
        throttleTime(minGap),
      );

      merge(
        merge(regularly$, backInView$).pipe(throttleTime(minGap)),
        reconnected$,
      )
        .pipe(takeUntilDestroyed())
        .subscribe(() => void this.updateCheck());
    } else {
      log.info("No service worker allow");
    }

    this._swUpdate?.versionUpdates
      ?.pipe(takeUntilDestroyed())
      .subscribe(this.onVersionEvent.bind(this));

    // With a new version ready, moving to another screen loads it without
    // the click: the work on the screen left is over (its unsaved-changes
    // guard has let the user go), and the new one would load anyway
    this._router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => screenOf(event.urlAfterRedirects)),
        pairwise(),
        filter(([from, to]) => from !== to),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this._applyUpdate();
      });
  }

  async updateCheck() {
    try {
      log.info("Checking for app updates...");
      this._isUpdateOffered = false;
      const updateFound = await this._swUpdate.checkForUpdate();
      log.info(
        updateFound
          ? "A new version is available."
          : "Already on the latest version.",
      );
    } catch (err) {
      log.error("Failed to check for updates:", err);
    }
  }

  onVersionEvent(evt: VersionEvent) {
    switch (evt.type) {
      case "VERSION_DETECTED":
        log.info(`Downloading new app version: ${evt.version.hash}`);
        break;
      case "VERSION_READY":
        log.info(`Current app version: ${evt.currentVersion.hash}`);
        log.info(`New app version ready for use: ${evt.latestVersion.hash}`);
        this._isUpdateReady = true;
        this._showAppUpdateAlert();
        break;
      case "VERSION_INSTALLATION_FAILED":
        log.info(
          `Failed to install app version '${evt.version.hash}': ${evt.error}`,
        );
        break;
    }
  }

  // Stays until the user reloads or moves to another screen, so an update
  // is never applied in the middle of their work, and returns after any
  // other message
  private _showAppUpdateAlert() {
    if (this._isUpdateOffered) {
      return;
    }
    this._isUpdateOffered = true;
    this._notifications
      .persistent("update.available", "update.reload")
      .subscribe(() => {
        this._applyUpdate();
      });
  }

  // Once a version is ready, and once only: a navigation or a click while
  // it activates doesn't apply it again
  private _applyUpdate(): void {
    if (!this._isUpdateReady) return;
    this._isUpdateReady = false;
    void this._swUpdate.activateUpdate().then(() => {
      this.reloadPage();
    });
  }

  // Separate so tests can stub it: the test DOM can't reload or spy on location
  /* v8 ignore next 3 */
  reloadPage(): void {
    document.location.reload();
  }
}
