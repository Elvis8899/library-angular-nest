import { ApplicationRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatSnackBar, MatSnackBarDismiss } from "@angular/material/snack-bar";
import {
  ErrorNotifier,
  Logger,
  Notifier,
  type TextKey,
} from "@elvis8899/kit-angular";
import {
  createServiceFactory,
  type SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { firstValueFrom, Subject } from "rxjs";
import {
  NotificationService,
  provideNotifications,
} from "./notification.service";
import { SNACK_BAR_CHUNK } from "./snackBarChunk";

const key = (name: string) => name as TextKey;
const updateKeys = [key("update.available"), key("update.reload")] as const;

describe("NotificationService", () => {
  let spectator: SpectatorService<NotificationService>;
  const createService = createServiceFactory({
    providers: [provideTranslateService()],
    service: NotificationService,
  });

  beforeEach(async () => {
    spectator = createService();
    const translate = spectator.inject(TranslateService);
    translate.setTranslation("en", {
      created: "{{ name }} created",
      unknown: "Something went wrong",
      common: { close: "Close" },
      update: { available: "A new version is available", reload: "Update" },
    });
    translate.use("en");
    await spectator.service.ready;
  });

  // The real snackbar, in the overlay; the newest one, since earlier tests'
  // snackbars are still animating out
  const snackBar = () => {
    spectator.inject(ApplicationRef).tick();
    const all = document.querySelectorAll("mat-snack-bar-container");
    return all.item(all.length - 1) as HTMLElement | null;
  };

  it("Should show a success in the current language, without a button", () => {
    // Act
    spectator.service.success(key("created"), { name: "Ana" });
    // Assert
    expect(snackBar()?.textContent).toContain("Ana created");
    expect(snackBar()?.classList).toContain("notification-success");
    expect(snackBar()?.querySelector("button")).toBeNull();
  });

  it("Should show a success with its action, and tell once it's picked", () => {
    // Arrange
    const picked = vi.fn();
    const open = vi.spyOn(spectator.inject(MatSnackBar), "open");
    // Act
    const message = spectator.service.successWithAction(
      key("created"),
      key("update.reload"),
      { name: "Ana" },
    );
    // Assert: nothing shows until someone waits for it
    expect(open).not.toHaveBeenCalled();
    // Act
    message.subscribe(picked);
    // Assert: no time of its own to close
    expect(snackBar()?.textContent).toContain("Ana created");
    expect(snackBar()?.classList).toContain("notification-success");
    expect(snackBar()?.classList).toContain("notification-action");
    expect(open.mock.calls[0][2]).not.toHaveProperty("duration");
    expect(picked).not.toHaveBeenCalled();
    // Act
    snackBar()!.querySelector("button")!.click();
    // Assert
    expect(picked).toHaveBeenCalledOnce();
  });

  it("Should show an error by key, with a close button", () => {
    // Act
    spectator.service.error(key("unknown"));
    // Assert
    expect(snackBar()?.textContent).toContain("Something went wrong");
    expect(snackBar()?.classList).toContain("notification-error");
    expect(snackBar()?.querySelector("button")?.textContent).toContain("Close");
  });

  it("Should show an error's own text", () => {
    // Act
    spectator.service.errorMessage("Code taken");
    // Assert
    expect(snackBar()?.textContent).toContain("Code taken");
    expect(snackBar()?.classList).toContain("notification-error");
  });

  it("Should close an error with its button", async () => {
    // Arrange
    const openSpy = vi.spyOn(spectator.inject(MatSnackBar), "open");
    spectator.service.errorMessage("Error");
    const dismissed = firstValueFrom(
      openSpy.mock.results[0].value.afterDismissed(),
    );
    // Act
    snackBar()!.querySelector("button")!.click();
    // Assert
    expect(await dismissed).toEqual({ dismissedByAction: true });
  });

  it("Should bring a persistent message back after an error is closed", async () => {
    // Arrange
    spectator.service.persistent(...updateKeys);
    spectator.service.errorMessage("Error");
    expect(snackBar()?.textContent).toContain("Error");
    // Act
    snackBar()!.querySelector("button")!.click();
    // Assert
    await vi.waitFor(() =>
      expect(snackBar()?.textContent).toContain("A new version is available"),
    );
  });
});

// A snackbar that behaves like Material's for this: opening one dismisses the
// one showing (here at once; Material after its exit animation)
class FakeSnackBarRef {
  private readonly _dismissed = new Subject<MatSnackBarDismiss>();
  private readonly _action = new Subject<void>();

  constructor(
    readonly message: string,
    readonly action?: string,
  ) {}

  afterDismissed() {
    return this._dismissed.asObservable();
  }

  onAction() {
    return this._action.asObservable();
  }

  dismiss(dismissedByAction = false) {
    this._dismissed.next({ dismissedByAction });
    this._dismissed.complete();
  }

  pickAction() {
    this._action.next();
    this._action.complete();
    this.dismiss(true);
  }
}

class FakeSnackBar {
  readonly opened: FakeSnackBarRef[] = [];
  current: FakeSnackBarRef | null = null;

  open(message: string, action?: string) {
    const previous = this.current;
    const ref = new FakeSnackBarRef(message, action);
    this.current = ref;
    this.opened.push(ref);
    previous?.dismiss();
    return ref;
  }

  // Closes the one showing, like its duration running out
  closeCurrent() {
    const ref = this.current;
    this.current = null;
    ref?.dismiss();
  }
}

describe("NotificationService persistent messages", () => {
  let spectator: SpectatorService<NotificationService>;
  let snackBar: FakeSnackBar;
  const createService = createServiceFactory({
    service: NotificationService,
    providers: [
      provideTranslateService(),
      { provide: MatSnackBar, useFactory: () => snackBar },
    ],
  });

  beforeEach(async () => {
    snackBar = new FakeSnackBar();
    spectator = createService();
    await spectator.service.ready;
  });

  // Without translations, messages are their keys
  const showing = () => snackBar.current?.message;

  it("Should show at once, and emit when its action is picked", () => {
    // Arrange
    const picked = vi.fn();
    // Act
    spectator.service.persistent(...updateKeys).subscribe(picked);
    // Assert
    expect(showing()).toBe("update.available");
    expect(snackBar.current?.action).toBe("update.reload");
    // Act
    snackBar.current?.pickAction();
    snackBar.current = null;
    // Assert
    expect(picked).toHaveBeenCalledTimes(1);
    expect(snackBar.opened).toHaveLength(1);
  });

  it("Should return after another message closes", () => {
    // Arrange
    spectator.service.persistent(...updateKeys);
    // Act
    spectator.service.errorMessage("Error");
    // Assert
    expect(showing()).toBe("Error");
    // Act
    snackBar.closeCurrent();
    // Assert
    expect(showing()).toBe("update.available");
  });

  it("Should return only after the last of several messages", () => {
    // Arrange
    spectator.service.persistent(...updateKeys);
    // Act
    spectator.service.success(key("created"));
    spectator.service.errorMessage("Error");
    // Assert
    expect(showing()).toBe("Error");
    // Act
    snackBar.closeCurrent();
    // Assert
    expect(showing()).toBe("update.available");
    expect(snackBar.opened.map((ref) => ref.message)).toEqual([
      "update.available",
      "created",
      "Error",
      "update.available",
    ]);
  });

  it("Should wait for a message already showing", () => {
    // Arrange
    spectator.service.errorMessage("Error");
    // Act
    spectator.service.persistent(...updateKeys);
    // Assert
    expect(showing()).toBe("Error");
    // Act
    snackBar.closeCurrent();
    // Assert
    expect(showing()).toBe("update.available");
  });

  it("Should show at once after an earlier message closed", () => {
    // Arrange
    spectator.service.errorMessage("Error");
    snackBar.closeCurrent();
    // Act
    spectator.service.persistent(...updateKeys);
    // Assert
    expect(showing()).toBe("update.available");
  });

  describe("an error's time", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const closedFlag = () => {
      const closed = { value: false };
      snackBar.current?.afterDismissed().subscribe(() => (closed.value = true));
      return closed;
    };

    it.each(["pointerdown", "keydown"])(
      "Should stay until the user acts, then 8 seconds (%s)",
      (event) => {
        // Arrange
        spectator.service.errorMessage("Error");
        const closed = closedFlag();
        // Act: they looked away
        vi.advanceTimersByTime(60_000);
        // Assert
        expect(closed.value).toBe(false);
        // Act
        document.dispatchEvent(new Event(event));
        vi.advanceTimersByTime(7999);
        // Assert
        expect(closed.value).toBe(false);
        // Act: a second action doesn't start it again
        document.dispatchEvent(new Event(event));
        vi.advanceTimersByTime(1);
        // Assert
        expect(closed.value).toBe(true);
      },
    );

    it("Should leave as much time to reach a success's action", () => {
      // Arrange
      spectator.service
        .successWithAction(key("created"), key("open"))
        .subscribe();
      const closed = closedFlag();
      // Act
      vi.advanceTimersByTime(60_000);
      document.dispatchEvent(new Event("keydown"));
      vi.advanceTimersByTime(7999);
      // Assert
      expect(closed.value).toBe(false);
      // Act
      vi.advanceTimersByTime(1);
      // Assert
      expect(closed.value).toBe(true);
    });

    it("Should stop counting once it's closed or replaced", () => {
      // Arrange
      spectator.service.errorMessage("Error");
      const dismiss = vi.spyOn(snackBar.current!, "dismiss");
      // Act
      spectator.service.success(key("created"));
      document.dispatchEvent(new Event("pointerdown"));
      vi.advanceTimersByTime(10_000);
      // Assert: dismissed once, by the new message
      expect(dismiss).toHaveBeenCalledTimes(1);
    });
  });

  it("Should return after a success with an action nobody waits for any longer", () => {
    // Arrange
    spectator.service.persistent(...updateKeys);
    const waiting = spectator.service
      .successWithAction(key("created"), key("open"))
      .subscribe();
    expect(showing()).toBe("created");
    // Act
    waiting.unsubscribe();
    // Assert
    expect(showing()).toBe("update.available");
  });

  it("Should not return once its action was picked", () => {
    // Arrange
    spectator.service.persistent(...updateKeys);
    snackBar.current?.pickAction();
    snackBar.current = null;
    // Act
    spectator.service.success(key("created"));
    snackBar.closeCurrent();
    // Assert
    expect(showing()).toBeUndefined();
    expect(snackBar.opened).toHaveLength(2);
  });
});

describe("NotificationService before the snackbar loads", () => {
  let snackBar: FakeSnackBar;
  const createService = createServiceFactory({
    service: NotificationService,
    providers: [
      provideTranslateService(),
      provideNotifications(),
      { provide: MatSnackBar, useFactory: () => snackBar },
    ],
  });

  beforeEach(() => {
    snackBar = new FakeSnackBar();
  });

  it("Should show the newest message once it has loaded", async () => {
    // Arrange
    const spectator = createService();
    // Act
    spectator.service.persistent(...updateKeys);
    spectator.service.success(key("created"));
    spectator.service.errorMessage("Error");
    await spectator.service.ready;
    // Assert: the others were replaced meanwhile
    expect(snackBar.opened.map((ref) => ref.message)).toEqual(["Error"]);
    // Act
    snackBar.closeCurrent();
    // Assert
    expect(snackBar.current?.message).toBe("update.available");
  });

  it("Should not show a success with an action nobody waits for by then", async () => {
    // Arrange
    const { service } = createService();
    // Act
    service
      .successWithAction(key("created"), key("open"))
      .subscribe()
      .unsubscribe();
    await service.ready;
    // Assert
    expect(snackBar.opened).toEqual([]);
  });

  it("Should show nothing once the app is gone", async () => {
    // Arrange
    const spectator = createService();
    const { service } = spectator;
    // Act
    service.success(key("created"));
    TestBed.resetTestingModule();
    // Assert
    await service.ready;
    expect(snackBar.opened).toEqual([]);
  });

  it("Should be where the kit shows its messages", () => {
    const spectator = createService();
    expect(spectator.inject(Notifier)).toBe(spectator.service);
    expect(spectator.inject(ErrorNotifier)).toBe(spectator.service);
  });
});

describe("NotificationService whose snackbar doesn't load", () => {
  const chunk = vi.fn<() => Promise<typeof MatSnackBar>>();
  const createService = createServiceFactory({
    service: NotificationService,
    providers: [
      provideTranslateService(),
      { provide: SNACK_BAR_CHUNK, useValue: chunk },
    ],
  });
  const alert = () => document.querySelector("[role=alert]");
  const status = () => document.querySelector("[role=status]");

  it("Should still show every message, with no library", async () => {
    // Arrange
    const log = vi.spyOn(Logger.prototype, "error").mockReturnValue();
    chunk.mockRejectedValue(new Error("offline"));
    const { service } = createService();
    const picked = vi.fn();
    // Act: one asked for before it failed, and one after
    service.persistent(...updateKeys).subscribe(picked);
    await service.ready;
    // Assert
    expect(log).toHaveBeenCalledOnce();
    expect(status()?.textContent).toContain("update.available");
    // Act
    service.successWithAction(key("created"), key("open")).subscribe();
    // Assert
    expect(
      status()?.querySelector(".notification-success.notification-action"),
    ).not.toBeNull();
    // Act
    service.errorMessage("Not saved");
    // Assert
    expect(alert()?.textContent).toContain("Not saved");
    expect(status()?.textContent).toBe("");
    // Act: closed, the persistent one comes back
    alert()!.querySelector("button")!.click();
    // Assert
    expect(alert()?.textContent).toBe("");
    expect(status()?.textContent).toContain("update.available");
    // Act
    status()!.querySelector("button")!.click();
    // Assert
    expect(picked).toHaveBeenCalledOnce();
    expect(status()?.textContent).toBe("");
    expect(chunk).toHaveBeenCalledOnce();
  });

  it("Should leave nothing on the page once the app is gone", async () => {
    // Arrange
    vi.spyOn(Logger.prototype, "error").mockReturnValue();
    chunk.mockRejectedValue(new Error("offline"));
    const { service } = createService();
    await service.ready;
    service.persistent(...updateKeys);
    // Act
    TestBed.resetTestingModule();
    // Assert
    expect(alert()).toBeNull();
    expect(status()).toBeNull();
  });
});
