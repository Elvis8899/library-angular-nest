import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { Credentials, ROLE } from "@app/models/credentials.entity";
import { ChangePasswordDialogComponent } from "@app/pages/auth/changePassword/changePassword.dialog.component";
import { AuthenticationService } from "@app/services/authentication.service";
import { LiveUpdatesService } from "@app/services/liveUpdates.service";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  createComponentFactory,
  Spectator,
} from "@elvis8899/kit-angular-testing";
import { NotificationService } from "@elvis8899/kit-angular/notifications";
import { provideTranslateService } from "@ngx-translate/core";
import { noop, Observable, of, Subject, throwError } from "rxjs";

Logger.level = LogLevel.Off;

describe("ChangePasswordDialogComponent", () => {
  let spectator: Spectator<ChangePasswordDialogComponent>;
  const credentials: Credentials = {
    accessToken: "access-new",
    refreshToken: "refresh-new",
    user: { id: "1", name: "Ana", email: "ana@example.com", role: ROLE.CLIENT },
  };
  const changePassword = vi.fn<(change: object) => Observable<Credentials>>(
    () => of(credentials),
  );
  const reconnect = vi.fn(noop);
  const dialogRefMock = { close: vi.fn(noop) };

  const createComponent = createComponentFactory({
    component: ChangePasswordDialogComponent,
    providers: [
      provideTranslateService(),
      { provide: MAT_DIALOG_DATA, useValue: undefined },
      { provide: MatDialogRef, useValue: dialogRefMock },
      { provide: AuthenticationService, useValue: { changePassword } },
      { provide: LiveUpdatesService, useValue: { reconnect } },
    ],
    mocks: [NotificationService],
  });

  beforeEach(() => {
    changePassword.mockClear();
    reconnect.mockClear();
    dialogRefMock.close.mockClear();
    spectator = createComponent();
  });

  const fillIn = (current: string, next: string) => {
    spectator.typeInElement(current, "input[name='currentPassword']");
    spectator.typeInElement(next, "input[name='newPassword']");
  };
  const submit = () => spectator.click("button[name='changePassword']");

  it("Should change the password, connect the socket again with the new tokens and close", () => {
    // Arrange
    fillIn("antiga", "novaSenha");
    // Act
    submit();
    // Assert
    expect(changePassword).toHaveBeenCalledExactlyOnceWith({
      currentPassword: "antiga",
      newPassword: "novaSenha",
    });
    expect(reconnect).toHaveBeenCalledTimes(1);
    expect(
      spectator.inject(NotificationService).success,
    ).toHaveBeenCalledExactlyOnceWith("auth.changePassword.changed");
    expect(dialogRefMock.close).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("Should not send an empty current password or a short new one", () => {
    // Act
    submit();
    fillIn("antiga", "abc");
    submit();
    // Assert
    expect(changePassword).not.toHaveBeenCalled();
    expect(spectator.queryAll("mat-error")).toHaveLength(1);
    expect(spectator.query("mat-error")).toHaveText(
      "auth.changePassword.newHint",
    );
  });

  it("Should show the API's refusal and stay open, the socket left alone", () => {
    // Arrange
    changePassword.mockReturnValueOnce(
      throwError(() => new Error("A senha atual está incorreta.")),
    );
    fillIn("errada", "novaSenha");
    // Act
    submit();
    // Assert
    expect(
      spectator.inject(NotificationService).errorMessage,
    ).toHaveBeenCalledExactlyOnceWith("A senha atual está incorreta.");
    expect(reconnect).not.toHaveBeenCalled();
    expect(dialogRefMock.close).not.toHaveBeenCalled();
    expect(spectator.component.saving()).toBe(false);
  });

  it("Should hold the button while it changes, and show the passwords on demand", () => {
    // Arrange
    changePassword.mockReturnValueOnce(new Subject<Credentials>());
    fillIn("antiga", "novaSenha");
    // Act
    submit();
    spectator.click("button[name='togglePasswords']");
    // Assert
    expect(spectator.query("button[name='changePassword']")).toBeDisabled();
    expect(spectator.query("input[name='newPassword']")).toHaveAttribute(
      "type",
      "text",
    );
    expect(spectator.query("button[name='togglePasswords']")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
