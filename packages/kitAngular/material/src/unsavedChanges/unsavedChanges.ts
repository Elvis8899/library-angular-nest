import { LocationStrategy } from "@angular/common";
import {
  DOCUMENT,
  EnvironmentProviders,
  inject,
  Injector,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from "@angular/core";
import {
  MAT_DIALOG_DEFAULT_OPTIONS,
  MatDialog,
  MatDialogConfig,
  MatDialogState,
} from "@angular/material/dialog";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { ConfirmDialog } from "../dialogs/confirmDialog/confirm.dialog.component";
import { HeldBackStrategy } from "./heldBack.strategy";
import { tellsItsChanges, UnsavedPage } from "./unsavedPage";

/**
 * Nothing a person changed is dropped without asking, in a dialog or on a
 * page. In every dialog, a click outside, Escape or Back asks first, and
 * closes at once while nothing was changed.
 * "Changed" is a form the person touched (Angular marks it dirty, and its
 * element `ng-dirty`, for what's typed or picked, never for what the code
 * fills in), or what the dialog itself answers with `hasUnsavedChanges()`,
 * for one that holds its fields in signals. A click handler that changes a
 * form (a line removed, a box ticked into a list) marks it as dirty.
 *
 * The dialog's own buttons close it with a value (Cancel's `false` or
 * `null`), which is never asked about; a dismissal is the one without. One
 * that stays open (`disableClose`, a save under way) never gets here.
 *
 * Back with nothing changed closes every dialog and leaves the screen, as
 * Material and the router have it. With something changed in any of them it
 * stays on the screen and only the dialog on top answers, as to Escape; but
 * `disableClose` asks too, or Back would seem broken, and a save under way
 * is waited for. A page with changes not saved (its route has `unsavedChangesGuard`) is asked
 * about the same way, once the dialogs over it, unchanged, are closed. An
 * open menu or list goes before any of it, and so do the app's own `layers`
 * (selectors of what it opens over the screen), which close on Escape.
 */
export const provideUnsavedChanges = ({
  layers = [],
}: {
  layers?: readonly string[];
} = {}): EnvironmentProviders =>
  makeEnvironmentProviders([
    { provide: LocationStrategy, useExisting: HeldBackStrategy },
    // Back holds a changed page before any dialog was opened
    provideEnvironmentInitializer(() => {
      inject(MAT_DIALOG_DEFAULT_OPTIONS);
    }),
    {
      provide: MAT_DIALOG_DEFAULT_OPTIONS,
      useFactory: () => {
        const injector = inject(Injector);
        const document = inject(DOCUMENT);
        const texts = injectKitTexts().unsavedChanges;
        // By the dialog's config, which is its own
        const asking = new WeakSet();
        const discarded = new WeakSet();

        // What the dialog of this id shows now
        const shows = (id: string, selector: string): boolean =>
          document.querySelector(`#${id} ${selector}`) !== null;
        const isChanged = (dialog: unknown, id: string): boolean =>
          tellsItsChanges(dialog)
            ? dialog.hasUnsavedChanges()
            : shows(id, ".ng-dirty");

        const ask = (config: MatDialogConfig, container: HTMLElement) => {
          asking.add(config);
          // The click outside took the focus from the field, and the question
          // gives it back to what had it
          if (!container.contains(document.activeElement)) container.focus();
          injector
            .get(ConfirmDialog)
            .confirm({
              title: texts.title,
              message: texts.dialog,
              confirmLabel: texts.discard,
              destructive: true,
            })
            .subscribe((discard) => {
              asking.delete(config);
              if (!discard) return;
              discarded.add(config);
              // Unless it closed meanwhile
              injector.get(MatDialog).getDialogById(container.id)?.close();
            });
        };

        const closePredicate: MatDialogConfig["closePredicate"] = (
          result,
          config,
          dialog,
        ) => {
          if (result !== undefined || discarded.has(config)) return true;
          // Its question is still closing
          if (asking.has(config)) return false;
          const container = document.getElementById(String(config.id));
          if (!container) return true;
          const changed = isChanged(dialog, container.id);
          if (changed) ask(config, container);
          return !changed;
        };

        const back = inject(HeldBackStrategy);
        back.layers = layers;
        back.holds = () => {
          const open = injector
            .get(MatDialog)
            .openDialogs.filter(
              (ref) => ref.getState() === MatDialogState.OPEN,
            );
          const changed = open.filter((ref) =>
            isChanged(ref.componentInstance, ref.id),
          );
          const page = injector.get(UnsavedPage);
          if (changed.length === 0 && !page.isAsking) {
            if (!page.isChanged()) return false;
            // One only its buttons close (a session's end) stays
            if (open.every((ref) => !ref.disableClose)) {
              open.forEach((ref) => {
                ref.close();
              });
              page.askOnBack();
            }
            return true;
          }
          const top = open[open.length - 1];
          const isSaving = shows(top.id, "[aria-busy=true]");
          if (!isSaving && (changed.includes(top) || !top.disableClose))
            top.close();
          return true;
        };
        return Object.assign(new MatDialogConfig(), { closePredicate });
      },
    },
  ]);
