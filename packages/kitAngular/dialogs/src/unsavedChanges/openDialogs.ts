import { DOCUMENT } from "@angular/common";
import { inject, Injectable } from "@angular/core";
import { MatDialogRef } from "@angular/material/dialog";
import { ɵHeldBackStrategy } from "@elvis8899/kit-angular";
import { tellsItsChanges } from "./unsavedPage";

// What the dialog of this id shows now
const shows = (document: Document, id: string, selector: string): boolean =>
  document.querySelector(`#${id} ${selector}`) !== null;

/** Whether the person changed something in the dialog of this id. */
export const isDialogChanged = (
  document: Document,
  dialog: unknown,
  id: string,
): boolean =>
  tellsItsChanges(dialog)
    ? dialog.hasUnsavedChanges()
    : shows(document, id, ".ng-dirty");

/** Whether the dialog of this id is saving. */
export const isDialogSaving = (document: Document, id: string): boolean =>
  shows(document, id, "[aria-busy=true]");

/**
 * What `provideUnsavedChanges` knows of the open dialogs and layers, for
 * what leaves the screen by the app's own doing (a notification tapped):
 * it asks, waits and closes as Back does.
 */
@Injectable({ providedIn: "root" })
export class OpenDialogs {
  private readonly _document = inject(DOCUMENT);
  private readonly _back = inject(ɵHeldBackStrategy);

  /** Whether the person changed something in an open dialog, which its
   * dismissal asks about. */
  isChanged({ componentInstance, id }: MatDialogRef<unknown>): boolean {
    return isDialogChanged(this._document, componentInstance, id);
  }

  /** Whether an open dialog is saving, which Back waits for. */
  isSaving({ id }: MatDialogRef<unknown>): boolean {
    return isDialogSaving(this._document, id);
  }

  /** Closes the menu, list or layer of the app's (`provideUnsavedChanges`'
   * `layers`) open on top, as Escape does. False when nothing is, or a
   * dialog is over it. */
  closeLayer(): boolean {
    return this._back.closeLayer();
  }
}
