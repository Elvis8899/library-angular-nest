import { PlatformLocation } from "@angular/common";
import { ApplicationRef, Component, signal, type Type } from "@angular/core";
import { MatDialog, type MatDialogConfig } from "@angular/material/dialog";
import { NavigationEnd, Router } from "@angular/router";
import { Logger, ɵChangedPage } from "@elvis8899/kit-angular";
import {
  createServiceFactory,
  type SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { StronglyTypedDialog } from "@elvis8899/kit-angular/dialogs";
import { provideTranslateService } from "@ngx-translate/core";
import { Subject } from "rxjs";
import { fakeHistory } from "../../src/testing/fakeHistory";
import { DIALOGS_CHUNK } from "./dialogsChunk";
import { provideUnsavedChanges } from "./unsavedChanges";

@Component({ template: `<input /><button [attr.aria-busy]="busy()"></button>` })
class PlainDialogComponent {
  readonly busy = signal(false);
}

@Component({ template: `<input />` })
class TellingDialogComponent extends StronglyTypedDialog<null, boolean> {
  readonly count = signal(0);

  hasUnsavedChanges(): boolean {
    return this.count() > 0;
  }
}

@Component({ template: `<input />` })
class TypedDialogComponent extends StronglyTypedDialog<null, boolean> {}

describe("provideUnsavedChanges, its dialogs not loaded", () => {
  let spectator: SpectatorService<MatDialog>;
  const browser = fakeHistory();
  const events = new Subject<NavigationEnd>();
  const confirm = vi.fn(() => false);
  const page = {
    shown: {},
    isChanged: vi.fn(() => false),
    discard: vi.fn(),
  };
  const createService = createServiceFactory({
    service: MatDialog,
    providers: [
      provideTranslateService(),
      { provide: Router, useValue: { events } },
      { provide: PlatformLocation, useValue: browser },
      { provide: ɵChangedPage, useValue: page },
      {
        provide: DIALOGS_CHUNK,
        useValue: () => Promise.reject(new Error("offline")),
      },
      provideUnsavedChanges({ layers: [".panel"] }),
    ],
  });

  const settle = async () => {
    spectator.inject(ApplicationRef).tick();
    await new Promise((resolve) => setTimeout(resolve));
    spectator.inject(ApplicationRef).tick();
  };
  const open = async <T>(component: Type<T>, config?: MatDialogConfig) => {
    const ref = spectator.service.open(component, config);
    await settle();
    return ref;
  };
  const field = () => {
    const fields = document.querySelectorAll("mat-dialog-container input");
    return fields.item(fields.length - 1);
  };
  const type = () =>
    field().dispatchEvent(new Event("input", { bubbles: true }));
  const key = (name: string, keyCode: number) =>
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: name,
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Material's dialog reads the keyCode alone
        keyCode,
        bubbles: true,
        cancelable: true,
      }),
    );
  const escape = () => key("Escape", 27);
  const click = (element: Element) =>
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const clickOutside = () =>
    click(document.querySelector(".cdk-overlay-backdrop")!);
  const opened = () => spectator.service.openDialogs.length;
  // Drawn over the page, as Material's are
  const overlay = (html: string) => {
    const element = document.createElement("div");
    element.innerHTML = html;
    (document.querySelector(".cdk-overlay-container") ?? document.body).append(
      element,
    );
    return element;
  };

  beforeEach(() => {
    vi.stubGlobal("confirm", confirm);
    confirm.mockReturnValue(false);
    page.isChanged.mockReturnValue(false);
    spectator = createService();
  });
  afterEach(async () => {
    spectator.service.closeAll();
    await settle();
    vi.unstubAllGlobals();
  });

  it.each([
    ["Escape", () => escape()],
    ["a click outside", () => clickOutside()],
  ])("Should ask in the browser's own window on %s", async (_, dismiss) => {
    // Arrange
    await open(PlainDialogComponent);
    type();
    // Act
    dismiss();
    await settle();
    // Assert: the app's words, and refused
    expect(confirm).toHaveBeenCalledExactlyOnceWith(
      "unsavedChanges.title\n\nunsavedChanges.dialog",
    );
    expect(opened()).toBe(1);
    // Act: agreed
    confirm.mockReturnValue(true);
    dismiss();
    await settle();
    // Assert
    expect(opened()).toBe(0);
  });

  it("Should go on asking once they failed to load, and say so in the log", async () => {
    // Arrange
    const error = vi.spyOn(Logger.prototype, "error").mockReturnValue();
    events.next(new NavigationEnd(1, "/", "/"));
    await settle();
    // Act
    await open(PlainDialogComponent);
    type();
    escape();
    // Assert
    expect(error).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("Should close at once while nothing changed, and leave other keys", async () => {
    // Arrange
    await open(PlainDialogComponent);
    key("a", 65);
    click(field());
    document.body.dispatchEvent(new Event("input", { bubbles: true }));
    expect(opened()).toBe(1);
    // Act
    escape();
    await settle();
    // Assert
    expect(confirm).not.toHaveBeenCalled();
    expect(opened()).toBe(0);
  });

  it("Should ask where a form was touched, or the dialog tells so", async () => {
    // Arrange
    await open(TypedDialogComponent);
    // What's typed isn't a change where the dialog's own form says nothing
    type();
    escape();
    await settle();
    expect(opened()).toBe(0);
    await open(TypedDialogComponent);
    field().classList.add("ng-dirty");
    // Act
    escape();
    // Assert
    expect(confirm).toHaveBeenCalledTimes(1);
    // Act
    const telling = await open(TellingDialogComponent);
    telling.componentInstance.count.set(1);
    escape();
    // Assert
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(opened()).toBe(2);
  });

  it("Should ask of an option picked from a list drawn over the dialog", async () => {
    // Arrange: with no dialog it's nobody's
    const before = overlay(`<div role="option"></div>`);
    click(before.firstElementChild!);
    before.remove();
    await open(PlainDialogComponent);
    const list = overlay(`<div role="option"></div>`);
    click(list.firstElementChild!);
    // Act: the list hears its own Escape
    escape();
    expect(confirm).not.toHaveBeenCalled();
    list.remove();
    escape();
    // Assert
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("Should see the dialog under a message, and not under its own list", async () => {
    // Arrange
    await open(PlainDialogComponent);
    type();
    const message = overlay(
      "<mat-snack-bar-container></mat-snack-bar-container>",
    );
    // Act
    escape();
    // Assert
    expect(confirm).toHaveBeenCalledOnce();
    message.remove();
    // Act
    field().insertAdjacentHTML(
      "afterend",
      `<div class="cdk-overlay-popover"></div>`,
    );
    escape();
    // Assert
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("Should not ask of one saving, or that only its buttons close", async () => {
    // Arrange
    const saving = await open(PlainDialogComponent, { disableClose: true });
    saving.componentInstance.busy.set(true);
    await settle();
    type();
    // Act
    escape();
    // Assert
    expect(confirm).not.toHaveBeenCalled();
    // Act
    await open(TypedDialogComponent, { disableClose: true });
    field().classList.add("ng-dirty");
    escape();
    // Assert
    expect(confirm).not.toHaveBeenCalled();
    expect(opened()).toBe(2);
  });

  describe("on Back", () => {
    const back = async () => {
      vi.stubGlobal("navigation", undefined);
      browser.emit();
      await settle();
    };

    it("Should stay on the changed dialog when refused", async () => {
      // Arrange
      await open(PlainDialogComponent);
      type();
      // Act
      await back();
      // Assert
      expect(confirm).toHaveBeenCalledOnce();
      expect(opened()).toBe(1);
    });

    it("Should leave once agreed, and at once while nothing changed", async () => {
      // Arrange
      await open(PlainDialogComponent);
      type();
      confirm.mockReturnValue(true);
      // Act
      await back();
      // Assert
      expect(opened()).toBe(0);
      // Act
      await open(PlainDialogComponent);
      await back();
      // Assert
      expect(confirm).toHaveBeenCalledOnce();
      expect(opened()).toBe(0);
    });

    it("Should wait for a save, unasked", async () => {
      // Arrange
      const { componentInstance } = await open(PlainDialogComponent);
      componentInstance.busy.set(true);
      type();
      await settle();
      // Act
      await back();
      // Assert
      expect(confirm).not.toHaveBeenCalled();
      expect(opened()).toBe(1);
    });

    it("Should ask of a changed page, once", async () => {
      // Arrange
      page.isChanged.mockReturnValue(true);
      await open(PlainDialogComponent);
      // Act
      await back();
      // Assert
      expect(confirm).toHaveBeenCalledExactlyOnceWith(
        "unsavedChanges.title\n\nunsavedChanges.page",
      );
      expect(opened()).toBe(1);
      expect(page.discard).not.toHaveBeenCalled();
      // Act: returned by the browser, then Back again
      browser.emit();
      confirm.mockReturnValue(true);
      await back();
      // Assert: its guard asks no more
      expect(page.discard).toHaveBeenCalledExactlyOnceWith(page.shown);
      expect(opened()).toBe(0);
    });
  });
});
