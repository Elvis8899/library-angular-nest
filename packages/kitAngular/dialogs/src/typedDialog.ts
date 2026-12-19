import {
  DestroyRef,
  Directive,
  inject,
  Injectable,
  InjectionToken,
  Type,
} from "@angular/core";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogConfig,
  MatDialogRef,
} from "@angular/material/dialog";
import { ɵOPEN_DIALOGS } from "@elvis8899/kit-angular";
import { map, Observable } from "rxjs";

// The factory Angular generates has a fallback for building the class
// directly, which can't happen for an abstract class
/* v8 ignore start */
/** A dialog's component: its `data` and `dialogRef` typed by what it takes
 * and what it closes with. */
@Directive()
export abstract class StronglyTypedDialog<DialogData, DialogResult> {
  /* v8 ignore stop */
  protected data = inject<DialogData>(MAT_DIALOG_DATA);
  protected dialogRef =
    inject<
      MatDialogRef<StronglyTypedDialog<DialogData, DialogResult>, DialogResult>
    >(MatDialogRef);

  constructor() {
    const open = inject(ɵOPEN_DIALOGS);
    const { id } = this.dialogRef;
    open.set(id, { screen: this, ref: this.dialogRef });
    inject(DestroyRef).onDestroy(() => open.delete(id));
  }
}

/** MatDialog, opening a StronglyTypedDialog with its data and answering its
 * result. `opener` is what a dialog's callers use. */
@Injectable({ providedIn: "root" })
export class TypedDialog {
  protected dialog = inject(MatDialog);

  open = <DialogData, DialogResult>(
    component: Type<StronglyTypedDialog<DialogData, DialogResult>>,
    config?: MatDialogConfig<DialogData>,
  ): MatDialogRef<
    StronglyTypedDialog<DialogData, DialogResult>,
    DialogResult
  > => this.dialog.open(component, config);
}

/** What an opener answers when its dialog closes: whether it closed with
 * `true` (a save). */
export const saved = (closedWith: unknown): boolean => closedWith === true;

/** What the dialog closed with, or `fallback` when dismissed. */
export const valueOr =
  <const Fallback>(fallback: Fallback) =>
  <Result>(closedWith: Result | undefined): Result | Fallback =>
    closedWith ?? fallback;

/** What the dialog closed with, or null when dismissed. */
export const valueOrNull = valueOr(null);

/** Nothing: the dialog only shows, and the opener answers once it closes. */
export const closed = (): void => undefined;

// A dialog that starts from nothing opens with no argument
type DataArgs<Data> = [Data] extends [null | undefined | void]
  ? []
  : [data: Data];

/** What a dialog's callers open it with: `open(data)`, or `open()` for a
 * dialog that takes no data. */
export interface Opener<Data, Answer> {
  open(...data: DataArgs<Data>): Observable<Answer>;
}

/**
 * The opener a dialog's callers inject, and their specs stand in for
 * (`{ provide: NameDialog, useValue: { open } }`): its `open(data)` opens
 * the component at its width, the screen's at most, and answers what
 * `result` reads from what it closed with. `disableClose`: only the
 * dialog's own buttons close it, not a click beside it or Escape.
 *
 *   export const NameDialog = opener(NameDialogComponent, {
 *     width: "520px",
 *     result: saved,
 *   });
 */
export const opener = <Data, Result, Answer>(
  component: Type<StronglyTypedDialog<Data, Result>>,
  {
    width,
    result,
    disableClose = false,
  }: {
    width: string;
    result: (closedWith: Result | undefined) => Answer;
    disableClose?: boolean;
  },
) =>
  new InjectionToken<Opener<Data, Answer>>(`${component.name} opener`, {
    providedIn: "root",
    factory: () => {
      const dialog = inject(TypedDialog);
      return {
        open: (...data) =>
          dialog
            .open(component, {
              ...(data.length > 0 && { data: data[0] }),
              width,
              maxWidth: "95vw",
              ...(disableClose && { disableClose }),
            })
            .afterClosed()
            .pipe(map(result)),
      };
    },
  });
