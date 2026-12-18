import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import {
  createComponentFactory,
  createServiceFactory,
  Spectator,
  SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { of } from "rxjs";
import { TypedDialog } from "../typedDialog";
import {
  ConfirmDialog,
  ConfirmDialogComponent,
  ConfirmDialogData,
} from "./confirm.dialog.component";

describe("ConfirmDialogComponent", () => {
  let spectator: Spectator<ConfirmDialogComponent>;
  const dialogRef = { close: vi.fn() };
  let data: ConfirmDialogData;
  const createComponent = createComponentFactory({
    component: ConfirmDialogComponent,
    providers: [
      provideTranslateService(),
      { provide: MatDialogRef, useValue: dialogRef },
      { provide: MAT_DIALOG_DATA, useFactory: () => data },
    ],
    detectChanges: false,
  });

  function create(options: ConfirmDialogData) {
    data = options;
    spectator = createComponent();
    const translate = spectator.inject(TranslateService);
    translate.setTranslation("en-US", {
      app: { home: "Home" },
      home: { welcome: "Hello, {{name}}." },
      common: { confirm: "Confirm", save: "Save" },
    });
    translate.use("en-US");
    spectator.detectChanges();
  }

  it("Should show the title, the message with its params and the default label", () => {
    // Act
    create({
      title: "app.home",
      message: "home.welcome",
      messageParams: { name: "Ana" },
    });
    // Assert
    expect(spectator.query("h2")).toHaveText("Home");
    expect(spectator.query("mat-dialog-content")).toHaveText("Hello, Ana.");
    expect(spectator.query("button[name='confirmDialog']")).toHaveText(
      "Confirm",
    );
    expect(spectator.query("button[name='confirmDialog']")).not.toHaveClass(
      "destructive",
    );
    expect(spectator.query("ul.details")).not.toExist();
  });

  it("Should list the details under the message", () => {
    create({
      title: "app.home",
      message: "home.welcome",
      details: ["0001 · 2 nails", "0002 · 1 glue"],
    });
    expect(
      spectator.queryAll("ul.details li").map((li) => li.textContent),
    ).toEqual(["0001 · 2 nails", "0002 · 1 glue"]);
  });

  it("Should use the given label and the destructive style", () => {
    // Act
    create({
      title: "books.add",
      message: "books.subtitle",
      confirmLabel: "common.save",
      destructive: true,
    });
    // Assert
    expect(spectator.query("button[name='confirmDialog']")).toHaveText("Save");
    expect(spectator.query("button[name='confirmDialog']")).toHaveClass(
      "destructive",
    );
  });

  it("Should close with true on confirm and false on cancel", () => {
    // Arrange
    create({
      title: "books.add",
      message: "books.subtitle",
    });
    // Act
    spectator.click("button[name='confirmDialog']");
    spectator.click("button[name='cancelDialog']");
    // Assert
    expect(dialogRef.close).toHaveBeenNthCalledWith(1, true);
    expect(dialogRef.close).toHaveBeenNthCalledWith(2, false);
  });
});

describe("ConfirmDialog", () => {
  let spectator: SpectatorService<ConfirmDialog>;
  const afterClosed = vi.fn();
  const typedDialogMock = { open: vi.fn(() => ({ afterClosed })) };
  const createService = createServiceFactory({
    service: ConfirmDialog,
    providers: [{ provide: TypedDialog, useValue: typedDialogMock }],
  });

  beforeEach(() => (spectator = createService()));

  it("Should open the dialog with the data", () => {
    // Arrange
    afterClosed.mockReturnValue(of(true));
    const data = {
      title: "books.add",
      message: "books.subtitle",
    } as const;
    // Act
    spectator.service.confirm(data).subscribe();
    // Assert
    expect(typedDialogMock.open).toHaveBeenCalledWith(ConfirmDialogComponent, {
      data,
      maxWidth: "440px",
    });
  });

  it.each([
    [true, true],
    [false, false],
    // Closed with Escape or a click outside
    [undefined, false],
  ])("Should emit %s as %s", (result, expected) => {
    // Arrange
    afterClosed.mockReturnValue(of(result));
    const emitted = vi.fn();
    // Act
    spectator.service
      .confirm({
        title: "books.add",
        message: "books.subtitle",
      } as const)
      .subscribe(emitted);
    // Assert
    expect(emitted).toHaveBeenCalledWith(expected);
  });
});
