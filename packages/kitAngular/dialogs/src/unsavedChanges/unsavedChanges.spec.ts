import { Location, PlatformLocation } from "@angular/common";
import { Component, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import {
  MAT_DIALOG_DEFAULT_OPTIONS,
  MatDialog,
  MatDialogConfig,
} from "@angular/material/dialog";
import {
  createServiceFactory,
  SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { DialogActionsComponent } from "@elvis8899/kit-angular/material";
import { provideTranslateService } from "@ngx-translate/core";
import { fakeHistory } from "../../../src/testing/fakeHistory";
import { StronglyTypedDialog, TypedDialog } from "../typedDialog";
import { provideUnsavedChanges } from "./unsavedChanges";
import { UnsavedPage } from "./unsavedPage";

@Component({
  selector: "app-name-dialog",
  template: `<form [formGroup]="form">
      <input formControlName="name" name="name" />
    </form>
    <app-dialog-actions [busy]="busy()" />`,
  imports: [DialogActionsComponent, ReactiveFormsModule],
})
class NameDialogComponent extends StronglyTypedDialog<null, boolean> {
  readonly form = new FormGroup({ name: new FormControl("") });
  readonly busy = signal(false);
}

@Component({
  selector: "app-count-dialog",
  template: `<input class="ng-dirty" name="count" />`,
})
class CountDialogComponent extends StronglyTypedDialog<null, boolean> {
  readonly count = signal(0);

  hasUnsavedChanges(): boolean {
    return this.count() > 0;
  }
}

describe("provideUnsavedChanges", () => {
  let spectator: SpectatorService<TypedDialog>;
  const closedWith = vi.fn();
  const browser = fakeHistory();
  const page = {
    isAsking: false,
    isChanged: vi.fn(() => false),
    askOnBack: vi.fn(),
  };
  const createService = createServiceFactory({
    service: TypedDialog,
    providers: [
      provideTranslateService(),
      provideUnsavedChanges(),
      { provide: PlatformLocation, useValue: browser },
      { provide: UnsavedPage, useValue: page },
    ],
  });

  const dialogs = () => spectator.inject(MatDialog).openDialogs;
  const question = () => spectator.query("app-confirm-dialog");
  const settle = async () => {
    spectator.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    spectator.detectChanges();
  };
  const escape = async () => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Material's dialog reads the keyCode alone
        keyCode: 27,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
  };
  // The first backdrop is the dialog's, under the question's
  const clickOutside = async () => {
    spectator.click(spectator.get(".cdk-overlay-backdrop"));
    await settle();
  };
  const answer = async (name: "cancelDialog" | "confirmDialog") => {
    spectator.click(spectator.get(`button[name='${name}']`));
    await settle();
  };
  const field = () => spectator.get<HTMLInputElement>("input[name='name']");

  const openName = async (config?: MatDialogConfig<null>) => {
    const ref = spectator.service.open(NameDialogComponent, config);
    ref.afterClosed().subscribe(closedWith);
    await settle();
    return ref.componentInstance as NameDialogComponent;
  };
  const type = (value: string) => {
    field().focus();
    field().value = value;
    field().dispatchEvent(new Event("input"));
    spectator.detectChanges();
  };

  beforeEach(() => {
    spectator = createService();
  });

  it.each([
    ["Escape", () => escape()],
    ["a click outside", () => clickOutside()],
  ])("Should close at once on %s while nothing changed", async (_, dismiss) => {
    // Arrange: what the code fills in isn't the person's
    const dialog = await openName();
    dialog.form.setValue({ name: "Ana" });
    await settle();
    // Act
    await dismiss();
    // Assert
    expect(question()).not.toExist();
    expect(closedWith).toHaveBeenCalledWith(undefined);
  });

  it.each([
    ["Escape", () => escape()],
    ["a click outside", () => clickOutside()],
  ])("Should ask on %s once something was typed", async (_, dismiss) => {
    // Arrange
    await openName();
    type("Ana");
    // Act
    await dismiss();
    // Assert
    expect(question()).toContainText("unsavedChanges.title");
    expect(question()).toContainText("unsavedChanges.dialog");
    expect(closedWith).not.toHaveBeenCalled();
    // Act
    await answer("confirmDialog");
    // Assert: closed as a dismissal
    expect(dialogs()).toHaveLength(0);
    expect(closedWith).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it("Should go back to the dialog, what was typed and the focus in it, and ask again", async () => {
    // Arrange
    await openName();
    type("Ana");
    // Act: the press outside takes the focus off the field
    field().blur();
    await clickOutside();
    await answer("cancelDialog");
    // Assert
    expect(question()).not.toExist();
    expect(field()).toHaveValue("Ana");
    expect(
      spectator.get("mat-dialog-container").contains(document.activeElement),
    ).toBe(true);
    // Act
    field().focus();
    await escape();
    await answer("cancelDialog");
    // Assert: the field it was on
    expect(document.activeElement).toBe(field());
    // Act
    await escape();
    // Assert
    expect(question()).toExist();
  });

  it("Should never ask twice at once", async () => {
    // Arrange
    await openName();
    type("Ana");
    await escape();
    // Act: a click that still reaches the dialog's own backdrop
    await clickOutside();
    // Assert
    expect(dialogs()).toHaveLength(2);
    // Act: Escape answers the question, as Back
    await escape();
    // Assert
    expect(dialogs()).toHaveLength(1);
    expect(closedWith).not.toHaveBeenCalled();
  });

  it("Should let the dialog's own buttons close it without asking", async () => {
    // Arrange
    await openName();
    type("Ana");
    // Act
    spectator.click(spectator.get("button[name='cancel']"));
    await settle();
    // Assert
    expect(question()).not.toExist();
    expect(closedWith).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("Should neither ask nor close while saving, nor with disableClose", async () => {
    // Arrange
    const dialog = await openName();
    type("Ana");
    dialog.busy.set(true);
    await settle();
    // Act
    await escape();
    await clickOutside();
    // Assert
    expect(dialogs()).toHaveLength(1);
    // Arrange
    dialogs()[0].close(false);
    await settle();
    await openName({ disableClose: true });
    type("Ana");
    // Act
    await escape();
    await clickOutside();
    // Assert
    expect(dialogs()).toHaveLength(1);
    expect(question()).not.toExist();
  });

  it("Should go by what the dialog answers where it tells its changes", async () => {
    // Arrange
    const open = async (count: number) => {
      const ref = spectator.service.open(CountDialogComponent);
      (ref.componentInstance as CountDialogComponent).count.set(count);
      await settle();
    };
    await open(0);
    // Act
    await escape();
    // Assert
    expect(dialogs()).toHaveLength(0);
    // Act
    await open(2);
    await escape();
    // Assert
    expect(question()).toExist();
  });

  it("Should leave a dialog that closed by itself meanwhile", async () => {
    // Arrange
    await openName();
    type("Ana");
    await escape();
    dialogs()[0].close(true);
    await settle();
    // Act
    await answer("confirmDialog");
    // Assert
    expect(dialogs()).toHaveLength(0);
    expect(closedWith).toHaveBeenCalledExactlyOnceWith(true);
  });

  describe("on Back", () => {
    // What the app hears, where Material closes every dialog and the router
    // leaves the screen
    const heard = vi.fn();
    const pop = () => {
      browser.emit();
    };
    // Held, the browser returns to the screen's entry: a second popstate
    const back = async () => {
      browser.forward.mockImplementationOnce(() => setTimeout(pop));
      pop();
      // It goes forward a moment later
      await new Promise((resolve) => setTimeout(resolve, 60));
      await settle();
    };
    const openCount = async (count: number) => {
      const ref = spectator.service.open(CountDialogComponent);
      (ref.componentInstance as CountDialogComponent).count.set(count);
      await settle();
    };

    beforeEach(() => {
      spectator.inject(Location).subscribe(heard);
    });

    it("Should leave it to the app with no dialog open, or nothing changed", async () => {
      // Arrange
      spectator.inject(MatDialog);
      // Act
      pop();
      // Assert
      expect(heard).toHaveBeenCalledTimes(1);
      // Arrange
      await openName();
      await openCount(0);
      // Act
      pop();
      // Assert
      expect(heard).toHaveBeenCalledTimes(2);
      expect(dialogs()).toHaveLength(0);
      expect(question()).not.toExist();
      expect(browser.forward).not.toHaveBeenCalled();
    });

    it("Should ask once something was typed, and stay on the screen", async () => {
      // Arrange
      await openName();
      type("Ana");
      // Act
      await back();
      // Assert
      expect(question()).toContainText("unsavedChanges.title");
      // Act: Back on the question is its Back
      await back();
      // Assert
      expect(question()).not.toExist();
      expect(field()).toHaveValue("Ana");
      expect(closedWith).not.toHaveBeenCalled();
      // Act
      await back();
      await answer("confirmDialog");
      // Assert
      expect(dialogs()).toHaveLength(0);
      expect(closedWith).toHaveBeenCalledExactlyOnceWith(undefined);
      expect(heard).not.toHaveBeenCalled();
      // Act
      pop();
      // Assert
      expect(heard).toHaveBeenCalledTimes(1);
    });

    it("Should only close the one on top over a changed one", async () => {
      // Arrange
      await openName();
      type("Ana");
      await openCount(0);
      // Act
      await back();
      // Assert
      expect(dialogs()).toHaveLength(1);
      expect(question()).not.toExist();
      expect(field()).toHaveValue("Ana");
      // Arrange
      await openCount(1);
      // Act
      await back();
      await answer("confirmDialog");
      // Assert: each asks for itself
      expect(dialogs()).toHaveLength(1);
      expect(closedWith).not.toHaveBeenCalled();
      expect(heard).not.toHaveBeenCalled();
    });

    it("Should ask with disableClose too, which over a changed one stays", async () => {
      // Arrange
      await openName();
      type("Ana");
      const ref = spectator.service.open(CountDialogComponent, {
        disableClose: true,
      });
      await settle();
      // Act
      await back();
      // Assert
      expect(dialogs()).toHaveLength(2);
      expect(question()).not.toExist();
      // Arrange
      (ref.componentInstance as CountDialogComponent).count.set(1);
      // Act
      await back();
      await answer("confirmDialog");
      // Assert
      expect(dialogs()).toHaveLength(1);
    });

    it("Should close what's open, unchanged, over a changed page and ask about it", async () => {
      // Arrange
      page.isChanged.mockReturnValue(true);
      await openName();
      await openCount(0);
      // Act
      await back();
      // Assert
      expect(dialogs()).toHaveLength(0);
      expect(page.askOnBack).toHaveBeenCalledTimes(1);
      expect(heard).not.toHaveBeenCalled();
    });

    it("Should keep one that only its buttons close over a changed page", async () => {
      // Arrange
      page.isChanged.mockReturnValue(true);
      await openName({ disableClose: true });
      // Act
      await back();
      // Assert
      expect(dialogs()).toHaveLength(1);
      expect(page.askOnBack).not.toHaveBeenCalled();
      expect(heard).not.toHaveBeenCalled();
    });

    it("Should answer the changed page's question as its Back", async () => {
      // Arrange
      page.isAsking = true;
      await openName();
      // Act
      await back();
      page.isAsking = false;
      // Assert
      expect(dialogs()).toHaveLength(0);
      expect(page.askOnBack).not.toHaveBeenCalled();
      expect(heard).not.toHaveBeenCalled();
    });

    it("Should wait for a save under way", async () => {
      // Arrange
      const dialog = await openName();
      type("Ana");
      dialog.busy.set(true);
      await settle();
      // Act
      await back();
      // Assert
      expect(dialogs()).toHaveLength(1);
      expect(question()).not.toExist();
      expect(heard).not.toHaveBeenCalled();
    });
  });

  it("Should let a dialog that's already gone close", () => {
    // Arrange
    const { closePredicate } = spectator.inject(MAT_DIALOG_DEFAULT_OPTIONS);
    // Act and assert
    expect(closePredicate?.(undefined, new MatDialogConfig(), null)).toBe(true);
  });
});
