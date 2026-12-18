import { Component } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import {
  createServiceFactory,
  SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { firstValueFrom } from "rxjs";
import {
  closed,
  opener,
  saved,
  StronglyTypedDialog,
  TypedDialog,
  valueOr,
  valueOrNull,
} from "./typedDialog";

@Component({
  selector: "app-greeting-dialog",
  template: `<p class="greeting">{{ data.name }}</p>`,
})
class GreetingDialogComponent extends StronglyTypedDialog<
  { name: string },
  number
> {
  close(result: number) {
    this.dialogRef.close(result);
  }
}

@Component({
  selector: "app-notice-dialog",
  template: `<p class="notice">{{ data ?? "no data" }}</p>`,
})
class NoticeDialogComponent extends StronglyTypedDialog<null, void> {}

describe("TypedDialog", () => {
  let spectator: SpectatorService<TypedDialog>;
  const createService = createServiceFactory(TypedDialog);

  beforeEach(() => (spectator = createService()));

  it("Should open the dialog with its data and return its result", async () => {
    // Act
    const ref = spectator.service.open(GreetingDialogComponent, {
      data: { name: "Ana" },
    });
    const closed = firstValueFrom(ref.afterClosed());
    spectator.detectChanges();
    // Assert
    expect(spectator.text(".greeting")).toBe("Ana");
    // Act
    (ref.componentInstance as GreetingDialogComponent).close(3);
    // Assert
    expect(await closed).toBe(3);
  });
});

describe("opener", () => {
  const GreetingDialog = opener(GreetingDialogComponent, {
    width: "480px",
    result: (closedWith) => closedWith ?? 0,
  });
  const createService = createServiceFactory(TypedDialog);

  it("Should open the component with its data at its width, answering what it reads", async () => {
    // Arrange
    const spectator = createService();
    const greet = () => {
      const answer = firstValueFrom(
        spectator.inject(GreetingDialog).open({ name: "Ana" }),
      );
      spectator.detectChanges();
      return answer;
    };
    const dialog = () => spectator.inject(MatDialog).openDialogs[0];
    // Act
    const closedWith = greet();
    // Assert
    expect(spectator.text(".greeting")).toBe("Ana");
    expect(
      spectator.queryLast<HTMLElement>(".cdk-overlay-pane")?.style.width,
    ).toBe("480px");
    // Act
    (dialog().componentInstance as GreetingDialogComponent).close(3);
    // Assert
    expect(await closedWith).toBe(3);
    // Act
    const dismissed = greet();
    dialog().close();
    // Assert
    expect(await dismissed).toBe(0);
  });

  it("Should open a dialog that takes no data with nothing, closing only from its buttons when asked", () => {
    // Arrange
    const spectator = createService();
    const NoticeDialog = opener(NoticeDialogComponent, {
      width: "400px",
      result: closed,
      disableClose: true,
    });
    // Act
    spectator.inject(NoticeDialog).open();
    spectator.detectChanges();
    // Assert
    expect(spectator.text(".notice")).toBe("no data");
    expect(spectator.inject(MatDialog).openDialogs[0].disableClose).toBe(true);
  });

  it("Should read a save, a value or a fallback, or only the closing", () => {
    expect([saved(true), saved(false), saved(undefined)]).toEqual([
      true,
      false,
      false,
    ]);
    expect([valueOrNull(2), valueOrNull(undefined)]).toEqual([2, null]);
    expect([valueOr(false)(2), valueOr(false)(undefined)]).toEqual([2, false]);
    expect(closed).not.toThrow();
  });
});
