import { inject, Injectable } from "@angular/core";
import { CanDeactivateFn } from "@angular/router";
import {
  BrowserLogin,
  ɵChangedPage,
  ɵHeldBackStrategy,
  type ɵHasUnsavedChanges,
} from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { Observable } from "rxjs";
import { ConfirmDialog } from "../confirmDialog/confirm.dialog.component";

/** A screen or a dialog that tells whether its changes are saved. */
export type HasUnsavedChanges = ɵHasUnsavedChanges;

/**
 * The page with changes not saved (a form's), and its question before
 * it's left: `unsavedChangesGuard` asks it on a link, and Back through
 * `askOnBack` (`provideUnsavedChanges`), before the browser leaves the
 * page's history entry: refused by the guard, the router would write the
 * page over the entry Back had reached.
 */
@Injectable({ providedIn: "root" })
export class UnsavedPage {
  private readonly _page = inject(ɵChangedPage);
  private readonly _confirm = inject(ConfirmDialog);
  private readonly _back = inject(ɵHeldBackStrategy);
  private readonly _texts = injectKitTexts().unsavedChanges;
  private _asking = false;

  /** Whether Back's question is open. */
  get isAsking(): boolean {
    return this._asking;
  }

  isChanged(): boolean {
    return this._page.isChanged();
  }

  isDiscarded(page: unknown): boolean {
    return this._page.isDiscarded(page);
  }

  ask(): Observable<boolean> {
    return this._confirm.confirm({
      title: this._texts.title,
      message: this._texts.page,
      confirmLabel: this._texts.discard,
      destructive: true,
    });
  }

  /** Asks about a Back that was held, and goes on with it once it's agreed. */
  askOnBack() {
    const page = this._page.shown;
    this._asking = true;
    this.ask().subscribe((leaves) => {
      this._asking = false;
      if (!leaves) return;
      this._page.discard(page);
      this._back.goOn();
    });
  }
}

/**
 * Asks before leaving a screen with unsaved changes (a form's):
 * `canDeactivate: [unsavedChangesGuard]` on its route. With the app's login
 * provided (`{ provide: BrowserLogin, useExisting: CredentialsService }`),
 * one that ended leaves without asking: staying would keep a form nothing
 * can save.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges | null> = (
  component,
) => {
  // No component when the route was never rendered
  if (!component?.hasUnsavedChanges()) return true;
  if (inject(BrowserLogin, { optional: true })?.current() === null) return true;
  const page = inject(UnsavedPage);
  return page.isDiscarded(component) || page.ask();
};
