import { Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatIconButton } from "@angular/material/button";
import { MatDialogContent, MatDialogTitle } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIcon } from "@angular/material/icon";
import { MatInput } from "@angular/material/input";
import { AuthenticationService } from "@app/services/authentication.service";
import { LiveUpdatesService } from "@app/services/liveUpdates.service";
import { NotificationService } from "@app/services/notification.service";
import { DialogActionsComponent } from "@app/shared/components/dialogActions/dialogActions.component";
import { StronglyTypedDialog } from "@app/shared/utils/typedDialog.utility";
import { injectSaving, Logger } from "@elvis8899/kit-angular";
import { MIN_PASSWORD_LENGTH } from "@library/contracts";
import { TranslatePipe } from "@ngx-translate/core";

const log = new Logger("ChangePasswordDialogComponent");

/**
 * The user's own new password, given with the current one (Trocar senha).
 * The API ends the account's other sessions, its other browsers' sockets
 * closed, and answers this tab new tokens: stored, and the socket, which
 * the API left open, connected again with them. Closes with true once
 * changed.
 */
@Component({
  selector: "app-change-password-dialog",
  templateUrl: "./changePassword.dialog.component.html",
  styleUrl: "./changePassword.dialog.component.scss",
  imports: [
    ReactiveFormsModule,
    DialogActionsComponent,
    MatDialogContent,
    MatDialogTitle,
    MatFormFieldModule,
    MatIcon,
    MatIconButton,
    MatInput,
    TranslatePipe,
  ],
})
export class ChangePasswordDialogComponent extends StronglyTypedDialog<
  undefined,
  boolean
> {
  private readonly _authentication = inject(AuthenticationService);
  private readonly _liveUpdates = inject(LiveUpdatesService);
  private readonly _notify = inject(NotificationService);
  private readonly _fb = inject(FormBuilder);

  readonly minLength = MIN_PASSWORD_LENGTH;
  readonly form = this._fb.nonNullable.group({
    currentPassword: ["", Validators.required],
    newPassword: [
      "",
      [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)],
    ],
  });
  readonly saving = injectSaving(log);
  readonly passwordsVisible = signal(false);

  togglePasswordsVisibility() {
    this.passwordsVisible.update((visible) => !visible);
  }

  change() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.run(
      this._authentication.changePassword(this.form.getRawValue()),
      () => {
        this._liveUpdates.reconnect();
        this._notify.success("auth.changePassword.changed");
        this.dialogRef.close(true);
      },
    );
  }
}
