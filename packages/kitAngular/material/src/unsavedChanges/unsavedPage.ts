import { inject, Injectable } from "@angular/core";
import {
  CanDeactivateFn,
  ChildrenOutletContexts,
  NavigationEnd,
  NavigationError,
  Router,
} from "@angular/router";
import { BrowserLogin } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { first, Observable } from "rxjs";
import { ConfirmDialog } from "../dialogs/confirmDialog/confirm.dialog.component";
import { HeldBackStrategy } from "./heldBack.strategy";

/** A screen or a dialog that tells whether its changes are saved. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const tellsItsChanges = (screen: unknown): screen is HasUnsavedChanges =>
  typeof screen === "object" &&
  screen !== null &&
  "hasUnsavedChanges" in screen;

// The page shown: the innermost outlet's
const pageOf = (contexts: ChildrenOutletContexts): unknown => {
  const context = contexts.getContext("primary");
  if (!context?.outlet?.isActivated) return null;
  return pageOf(context.children) ?? context.outlet.component;
};

/**
 * The page with changes not saved (a form's), and its question before
 * it's left: `unsavedChangesGuard` asks it on a link, and Back through
 * `askOnBack` (`provideUnsavedChanges`), before the browser leaves the
 * page's history entry: refused by the guard, the router would write the
 * page over the entry Back had reached.
 */
@Injectable({ providedIn: "root" })
export class UnsavedPage {
  private readonly _contexts = inject(ChildrenOutletContexts);
  private readonly _router = inject(Router);
  private readonly _confirm = inject(ConfirmDialog);
  private readonly _back = inject(HeldBackStrategy);
  private readonly _texts = injectKitTexts().unsavedChanges;
  private _asking = false;
  // The page its person agreed to leave, until it's left
  private _discarded: unknown = null;

  /** Whether Back's question is open. */
  get isAsking(): boolean {
    return this._asking;
  }

  isChanged(): boolean {
    const page = pageOf(this._contexts);
    return tellsItsChanges(page) && page.hasUnsavedChanges();
  }

  isDiscarded(page: unknown): boolean {
    return page === this._discarded;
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
    const page = pageOf(this._contexts);
    this._asking = true;
    this.ask().subscribe((leaves) => {
      this._asking = false;
      if (!leaves) return;
      this._discarded = page;
      this._router.events
        .pipe(
          first(
            (event) =>
              event instanceof NavigationEnd ||
              event instanceof NavigationError,
          ),
        )
        .subscribe(() => (this._discarded = null));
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
