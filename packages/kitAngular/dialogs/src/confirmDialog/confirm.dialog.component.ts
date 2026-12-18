import { Component, inject, Injectable } from "@angular/core";
import { MatButton } from "@angular/material/button";
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from "@angular/material/dialog";
import type { TextKey, TextParams } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";
import { map, Observable } from "rxjs";
import { StronglyTypedDialog, TypedDialog } from "../typedDialog";

export interface ConfirmDialogData {
  // messageParams fills the message's placeholders
  title: TextKey;
  message: TextKey;
  messageParams?: TextParams;
  confirmLabel?: TextKey;
  // What the action takes, already written, one per line under the message
  // (the items of an order)
  details?: readonly string[];
  // Shows the confirm button in the error color, for actions that remove or
  // end something
  destructive?: boolean;
}

@Component({
  selector: "app-confirm-dialog",
  templateUrl: "./confirm.dialog.component.html",
  styleUrl: "./confirm.dialog.component.scss",
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    TranslatePipe,
  ],
})
export class ConfirmDialogComponent extends StronglyTypedDialog<
  ConfirmDialogData,
  boolean
> {
  protected readonly texts = injectKitTexts();
  readonly options = this.data;
}

/**
 * Asks for confirmation; emits true only when the user confirms.
 *
 *   this._confirm
 *     .confirm({ title: "books.remove", message: "books.removing", destructive: true })
 *     .pipe(filter(Boolean), …)
 */
@Injectable({ providedIn: "root" })
export class ConfirmDialog {
  private readonly _dialog = inject(TypedDialog);

  confirm(data: ConfirmDialogData): Observable<boolean> {
    return this._dialog
      .open(ConfirmDialogComponent, { data, maxWidth: "440px" })
      .afterClosed()
      .pipe(map((confirmed) => confirmed === true));
  }
}
