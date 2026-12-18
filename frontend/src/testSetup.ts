import { DOCUMENT } from "@angular/common";
import {
  APP_ID,
  CSP_NONCE,
  inject,
  PLATFORM_ID,
  ɵSHARED_STYLES_HOST as SHARED_STYLES_HOST,
} from "@angular/core";
import { ɵSharedStylesHost as SharedStylesHost } from "@angular/platform-browser";
import { LiveUpdatesService } from "@app/services/liveUpdates.service";
import { NotificationService } from "@app/services/notification.service";
import { kitTexts, money } from "@app/shared/i18n/kitTexts";
import "@app/shared/i18n/locales";
import {
  CHANGE_SETTLE_MS,
  ErrorNotifier,
  LiveChanges,
  LOAD_APP,
  Notifier,
} from "@elvis8899/kit-angular";
import {
  defineGlobalsInjections,
  domMatchers,
} from "@elvis8899/kit-angular-testing";

// toHaveText, toExist, toHaveClass…: the kit's DOM matchers
expect.extend(domMatchers);

// The spec files of a worker share one DOM (Angular's isolate: false), so
// what a test leaves behind reaches every later file.

// TestBed's teardown destroys each test's module: without it (Spectator's
// default, which the specs once ran on) each test left its styles in <head>,
// Material's overlay container in <body> and its subscriptions behind, and
// every spec ran slower than the last, past Vitest's 5s timeout on CI's 4
// CPUs
//
// The teardown also took each component's <style> out of <head>, and the
// next test put it back, so the test DOM parsed every stylesheet again in
// every test (a sixth of the suite's time under jsdom). This host adds each
// stylesheet once per worker and leaves it: a component's styles only match
// its own elements, and Material's are the same in every test.
const addedStyles = new Set<string>();
class WorkerStylesHost extends SharedStylesHost {
  override addStyles(styles: string[], urls?: string[]): void {
    for (const style of styles) {
      if (addedStyles.has(style)) continue;
      addedStyles.add(style);
      const element = document.createElement("style");
      element.textContent = style;
      document.head.appendChild(element);
    }
    super.addStyles([], urls);
  }
  override removeStyles(_styles: string[], urls?: string[]): void {
    super.removeStyles([], urls);
  }
}
defineGlobalsInjections({
  teardown: { destroyAfterEach: true },
  providers: [
    kitTexts,
    money,
    // As app.config.ts: the messages, and a screen's changes
    { provide: Notifier, useExisting: NotificationService },
    { provide: LiveChanges, useExisting: LiveUpdatesService },
    { provide: ErrorNotifier, useExisting: NotificationService },
    // A test's page can't be loaded anew (the kit's BrowserLogin)
    { provide: LOAD_APP, useValue: () => undefined },
    // A screen's data loads again at once on a change (injectScreenData)
    { provide: CHANGE_SETTLE_MS, useValue: 0 },
    {
      provide: SHARED_STYLES_HOST,
      useFactory: () =>
        new WorkerStylesHost(
          inject(DOCUMENT),
          inject(APP_ID),
          inject(CSP_NONCE, { optional: true }),
          inject(PLATFORM_ID),
        ),
    },
  ],
});

// A login saved by one spec was the next
// spec's current user
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
