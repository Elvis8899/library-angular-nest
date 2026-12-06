import { ApplicationRef, signal } from "@angular/core";
import { RESOURCE } from "@app/services/liveUpdates.service";
import { NotificationService } from "@app/services/notification.service";
import {
  CHANGE_SETTLE_MS,
  changeSettleMs,
  injectScreenData,
  ScreenData,
} from "@app/shared/utils/screenData.utility";
import { liveUpdatesTesting } from "@app/shared/utils/test/liveUpdates";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";
import { of, Subject, throwError } from "rxjs";

Logger.level = LogLevel.Off;

describe("injectScreenData", () => {
  let spectator: SpectatorInjectionContext;
  const notify = { errorMessage: vi.fn(), success: vi.fn() };
  const log = new Logger("test");
  const live = liveUpdatesTesting();
  const createInjectionContext = createInjectionContextFactory({
    providers: [
      { provide: NotificationService, useValue: notify },
      live.provider,
      // The real wait, which the other specs skip
      { provide: CHANGE_SETTLE_MS, useValue: changeSettleMs },
    ],
  });

  beforeEach(() => {
    notify.errorMessage.mockClear();
    notify.success.mockClear();
    spectator = createInjectionContext();
  });

  const tick = () => {
    spectator.inject(ApplicationRef).tick();
  };

  it("Should be undefined while it loads, then the value", () => {
    // Arrange
    const answer = new Subject<string>();
    // Act
    const data = spectator.runInInjectionContext(() =>
      injectScreenData(log, { load: () => answer }),
    );
    // Assert
    expect(data()).toBeUndefined();
    answer.next("loaded");
    expect(data()).toBe("loaded");
  });

  it("Should load again on reload, keeping the value meanwhile", () => {
    // Arrange
    let answer = new Subject<number>();
    const data = spectator.runInInjectionContext(() =>
      injectScreenData(log, { load: () => answer }),
    );
    answer.next(1);
    answer = new Subject<number>();
    // Act
    data.reload();
    // Assert
    expect(data()).toBe(1);
    answer.next(2);
    expect(data()).toBe(2);
  });

  it("Should fail as null with the API's message, or only logged when quiet", () => {
    // Act
    const shown = spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        load: () => throwError(() => ({ message: "Falhou" })),
      }),
    );
    const quiet = spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        quiet: true,
        load: () => throwError(() => ({ message: "Calado" })),
      }),
    );
    // Assert
    expect(shown()).toBeNull();
    expect(quiet()).toBeNull();
    expect(notify.errorMessage.mock.calls).toEqual([["Falhou"]]);
  });

  it("Should load again on its resources' changes, of its record or none", () => {
    // Arrange
    vi.useFakeTimers();
    const load = vi.fn(() => of("x"));
    const id = signal("u1");
    spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        watch: [{ resource: RESOURCE.USERS, key: id }],
        load,
      }),
    );
    const settled = (change: () => void) => {
      change();
      vi.advanceTimersByTime(changeSettleMs);
    };
    // Act
    settled(() => live.change(RESOURCE.USERS, { key: "u2" }));
    settled(() => live.change(RESOURCE.USERS, { key: "u1" }));
    settled(() => live.change(RESOURCE.USERS));
    // Assert: the first load, then u1's and no user's in particular
    expect(load).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it("Should load once for the changes that come together", () => {
    // Arrange
    vi.useFakeTimers();
    const load = vi.fn(() => of("x"));
    spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        watch: [RESOURCE.USERS],
        load,
      }),
    );
    // Act: one save's changes
    live.change(RESOURCE.USERS, { key: "u1" });
    live.change(RESOURCE.USERS, { key: "u2" });
    vi.advanceTimersByTime(changeSettleMs - 1);
    // Assert: still waiting
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(load).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("Should load at once on reload, ending the wait of the changes before it", () => {
    // Arrange
    vi.useFakeTimers();
    const load = vi.fn(() => of("x"));
    const data = spectator.runInInjectionContext(() =>
      injectScreenData(log, { watch: [RESOURCE.USERS], load }),
    );
    // Act: the socket's echo of the screen's save, then its own reload
    live.change(RESOURCE.USERS);
    data.reload();
    // Assert
    expect(load).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(changeSettleMs);
    expect(load).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("Should wait longer for the changes to settle when debounced", () => {
    // Arrange
    vi.useFakeTimers();
    const load = vi.fn(() => of("x"));
    spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        watch: [RESOURCE.USERS],
        debounce: 1000,
        load,
      }),
    );
    // Act
    live.change(RESOURCE.USERS);
    live.change(RESOURCE.USERS);
    vi.advanceTimersByTime(999);
    // Assert
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(load).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("Should load per parameter, loading again when it changes", () => {
    // Arrange
    const day = signal("2026-11-01");
    const answers = new Map<string, Subject<string>>();
    const data: ScreenData<string> = spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        params: day,
        load: (each) => {
          const answer = new Subject<string>();
          answers.set(each, answer);
          return answer;
        },
      }),
    );
    tick();
    answers.get("2026-11-01")?.next("first");
    // Act
    day.set("2026-11-02");
    tick();
    // Assert
    expect(data()).toBeUndefined();
    answers.get("2026-11-02")?.next("second");
    expect(data()).toBe("second");
  });

  it("Should keep the value while a change it keeps loads, blanking otherwise", () => {
    // Arrange: a list's pages, kept within one filter, blanked across
    const params = signal({ role: "client", page: 0 });
    const answers = new Map<string, Subject<string>>();
    const data: ScreenData<string> = spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        params,
        keep: (before, after) => before.role === after.role,
        load: ({ role, page }) => {
          const answer = new Subject<string>();
          answers.set(`${role} ${String(page)}`, answer);
          return answer;
        },
      }),
    );
    tick();
    answers.get("client 0")?.next("first page");
    // Act: another page
    params.set({ role: "client", page: 1 });
    tick();
    // Assert
    expect(data()).toBe("first page");
    answers.get("client 1")?.next("second page");
    expect(data()).toBe("second page");
    // Another filter blanks it
    params.set({ role: "admin", page: 0 });
    tick();
    expect(data()).toBeUndefined();
  });

  it("Should tell a change made from the screen, then reload", () => {
    // Arrange
    const load = vi.fn(() => of("x"));
    const data = spectator.runInInjectionContext(() =>
      injectScreenData(log, { load }),
    );
    const changed = data.changed("users.deactivated", { name: "Ana" });
    // Act
    changed.next?.(undefined);
    changed.error?.({ message: "Recusado" });
    // Assert
    expect(notify.success).toHaveBeenCalledWith("users.deactivated", {
      name: "Ana",
    });
    expect(load).toHaveBeenCalledTimes(2);
    expect(notify.errorMessage).toHaveBeenCalledWith("Recusado");
  });
});
