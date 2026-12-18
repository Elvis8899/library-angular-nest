import { ApplicationRef, signal } from "@angular/core";
import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";
import { filter, of, Subject, throwError } from "rxjs";
import { Logger, LogLevel } from "../utils/logger";
import { LiveChanges, type Change } from "./changes";
import { Notifier } from "./notifier";
import { CHANGE_SETTLE_MS, injectScreenData, ScreenData } from "./screenData";

Logger.level = LogLevel.Off;

describe("injectScreenData", () => {
  let spectator: SpectatorInjectionContext;
  const notify = { errorMessage: vi.fn(), success: vi.fn() };
  const log = new Logger("test");
  const changes = new Subject<Change>();
  const live = {
    change: (resource: Change["resource"], details: Partial<Change> = {}) => {
      changes.next({ resource, ...details });
    },
  };
  const createInjectionContext = createInjectionContextFactory({
    providers: [
      { provide: Notifier, useValue: notify },
      {
        provide: LiveChanges,
        useValue: {
          changes: (resource: string) =>
            changes.pipe(filter((change) => change.resource === resource)),
        },
      },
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
        watch: [{ resource: "users", key: id }],
        load,
      }),
    );
    const settled = (change: () => void) => {
      change();
      vi.advanceTimersByTime(500);
    };
    // Act
    settled(() => live.change("users", { key: "u2" }));
    settled(() => live.change("users", { key: "u1" }));
    settled(() => live.change("users"));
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
        watch: ["users"],
        load,
      }),
    );
    // Act: one save's changes
    live.change("users", { key: "u1" });
    live.change("users", { key: "u2" });
    vi.advanceTimersByTime(500 - 1);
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
      injectScreenData(log, { watch: ["users"], load }),
    );
    // Act: the socket's echo of the screen's save, then its own reload
    live.change("users");
    data.reload();
    // Assert
    expect(load).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(500);
    expect(load).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("Should wait longer for the changes to settle when debounced", () => {
    // Arrange
    vi.useFakeTimers();
    const load = vi.fn(() => of("x"));
    spectator.runInInjectionContext(() =>
      injectScreenData(log, {
        watch: ["users"],
        debounce: 1000,
        load,
      }),
    );
    // Act
    live.change("users");
    live.change("users");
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

  it("Should load at once on a change with no wait (the specs' setup)", () => {
    const fast = createInjectionContext({
      providers: [{ provide: CHANGE_SETTLE_MS, useValue: 0 }],
    });
    const load = vi.fn(() => of(1));
    fast.runInInjectionContext(() =>
      injectScreenData(log, { watch: ["users"], load }),
    );
    live.change("users");
    expect(load).toHaveBeenCalledTimes(2);
  });
});
