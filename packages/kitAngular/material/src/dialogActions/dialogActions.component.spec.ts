import { signal } from "@angular/core";
import { MatDialogRef } from "@angular/material/dialog";
import {
  createHostFactory,
  SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { DialogActionsComponent } from "./dialogActions.component";

describe("DialogActionsComponent", () => {
  let spectator: SpectatorHost<DialogActionsComponent>;
  const close = vi.fn();
  const dialogRef = { close, disableClose: false as boolean | undefined };
  const createHost = createHostFactory({
    component: DialogActionsComponent,
    providers: [
      provideTranslateService(),
      { provide: MatDialogRef, useValue: dialogRef },
    ],
  });
  const primary = () => spectator.query("button[name='save']");

  beforeEach(() => {
    dialogRef.disableClose = false;
  });

  it("Should cancel, and accept with the primary button", () => {
    // Arrange
    const accept = vi.fn();
    spectator = createHost(
      `<app-dialog-actions (accept)="accept()"><button name="more">+</button></app-dialog-actions>`,
      { hostProps: { accept } },
    );
    // Assert: projected buttons go between the two
    expect(
      spectator.queryAll("button").map((button) => button.getAttribute("name")),
    ).toEqual(["cancel", "more", "save"]);
    expect(primary()).toHaveText("common.save");
    expect(primary()).toHaveAttribute("type", "button");
    expect(primary()).not.toHaveClass("destructive");
    // Act
    spectator.click(primary());
    spectator.click("button[name='cancel']");
    // Assert
    expect(accept).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith(false);
  });

  it("Should submit its form instead, and close with the result given", () => {
    // Arrange
    const accept = vi.fn();
    const submitted = vi.fn((event: Event) => event.preventDefault());
    spectator = createHost(
      `<form id="f" (submit)="submitted($event)"></form>
       <app-dialog-actions (accept)="accept()" [cancelResult]="null" [destructive]="true" form="f" label="common.confirm" name="confirm" />`,
      { hostProps: { accept, submitted } },
    );
    const button = spectator.get("button[name='confirm']");
    // Act
    spectator.click(button);
    spectator.click("button[name='cancel']");
    // Assert
    expect(button).toHaveText("common.confirm");
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toHaveClass("destructive");
    expect(submitted).toHaveBeenCalledTimes(1);
    expect(accept).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledWith(null);
  });

  it("Should hold the button while busy, and when disabled", () => {
    // Arrange
    const busy = signal(true);
    const disabled = signal(false);
    spectator = createHost(
      `<app-dialog-actions [busy]="busy()" [disabled]="disabled()" />`,
      { hostProps: { busy, disabled } },
    );
    // Assert
    expect(primary()).toBeDisabled();
    expect(
      spectator.query("mat-progress-spinner", { within: primary() }),
    ).toExist();
    // Act
    busy.set(false);
    disabled.set(true);
    spectator.detectChanges();
    // Assert
    expect(primary()).toBeDisabled();
    expect(primary()).toHaveText("common.save");
    // Act
    disabled.set(false);
    spectator.detectChanges();
    // Assert
    expect(primary()).not.toBeDisabled();
  });

  it("Should keep the dialog open while busy", () => {
    // Arrange
    const busy = signal(true);
    spectator = createHost(`<app-dialog-actions [busy]="busy()" />`, {
      hostProps: { busy },
    });
    // Assert: Cancel, Esc and a click outside wait for the answer
    expect(dialogRef.disableClose).toBe(true);
    expect(spectator.query("button[name='cancel']")).toBeDisabled();
    // Act
    busy.set(false);
    spectator.detectChanges();
    // Assert
    expect(dialogRef.disableClose).toBe(false);
    expect(spectator.query("button[name='cancel']")).not.toBeDisabled();
  });

  it("Should only close, with the result given, when closeOnly", () => {
    // Arrange
    spectator = createHost(
      `<app-dialog-actions [cancelResult]="true" closeOnly><button name="more">+</button></app-dialog-actions>`,
    );
    // Assert: the buttons projected go after Close, and there's no primary
    expect(
      spectator.queryAll("button").map((button) => button.getAttribute("name")),
    ).toEqual(["close", "more"]);
    expect(spectator.query("button[name='close']")).toHaveText("common.close");
    // Act
    spectator.click("button[name='close']");
    // Assert
    expect(close).toHaveBeenCalledWith(true);
  });

  it("Should keep a dialog opened with disableClose so", () => {
    // Arrange
    dialogRef.disableClose = true;
    // Act
    spectator = createHost(`<app-dialog-actions [busy]="false" />`);
    // Assert
    expect(dialogRef.disableClose).toBe(true);
  });
});
