import {
  booleanAttribute,
  Component,
  effect,
  inject,
  input,
  InputSignal,
  output,
} from "@angular/core";
import { MatButton } from "@angular/material/button";
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogRef,
} from "@angular/material/dialog";
import type { TextKey } from "@elvis8899/kit-angular";
import { BusyDirective } from "@elvis8899/kit-angular/busy";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";

/**
 * A dialog's Cancel and primary button, the spinner on it while `busy`.
 * With `form` (the form's id) the button submits that form; otherwise it
 * emits `accept`. Other buttons are projected between the two. While
 * `busy` the dialog stays open: Cancel, Esc and a click outside wait for
 * the save's answer, which a slow save would otherwise lose from sight.
 * With `closeOnly` (a dialog that only shows, or acts through its own
 * buttons) it's one Close button, the projected ones after it.
 */
@Component({
  selector: "app-dialog-actions",
  templateUrl: "./dialogActions.component.html",
  styleUrl: "./dialogActions.component.scss",
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    BusyDirective,
    TranslatePipe,
  ],
})
export class DialogActionsComponent {
  protected readonly texts = injectKitTexts();
  readonly label: InputSignal<TextKey> = input<TextKey>(this.texts.save);
  // The primary button's name, for the specs
  readonly name = input("save");
  readonly busy = input(false);
  readonly disabled = input(false);
  // In the error color, for actions that remove or end something; its
  // dismiss then says Back, as "Cancel" would read as the action itself
  readonly destructive = input(false);
  readonly form = input<string>();
  readonly closeOnly = input(false, { transform: booleanAttribute });
  // What the dialog closes with on Cancel (or Close)
  readonly cancelResult = input<unknown>(false);
  readonly accept = output();

  private readonly _dialogRef = inject(MatDialogRef);
  // A dialog opened with disableClose stays so
  private readonly _alwaysOpen = this._dialogRef.disableClose;

  constructor() {
    effect(() => {
      this._dialogRef.disableClose = this.busy() || this._alwaysOpen;
    });
  }
}
