import { inject, Injectable } from "@angular/core";
import {
  ChildrenOutletContexts,
  NavigationEnd,
  NavigationError,
  Router,
} from "@angular/router";
import { first } from "rxjs";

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

/** The page shown, with changes not saved or not, and whether its person
 * agreed to drop them. */
@Injectable({ providedIn: "root" })
export class ChangedPage {
  private readonly _contexts = inject(ChildrenOutletContexts);
  private readonly _router = inject(Router);
  private _discarded: unknown = null;

  get shown(): unknown {
    return pageOf(this._contexts);
  }

  isChanged(): boolean {
    const page = this.shown;
    return tellsItsChanges(page) && page.hasUnsavedChanges();
  }

  isDiscarded(page: unknown): boolean {
    return page === this._discarded;
  }

  /** The person agreed to leave `page`: it's asked about no more until it's
   * left. */
  discard(page: unknown): void {
    this._discarded = page;
    this._router.events
      .pipe(
        first(
          (event) =>
            event instanceof NavigationEnd || event instanceof NavigationError,
        ),
      )
      .subscribe(() => (this._discarded = null));
  }
}
