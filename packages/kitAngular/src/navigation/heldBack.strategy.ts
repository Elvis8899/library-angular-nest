import {
  DOCUMENT,
  LocationStrategy,
  PathLocationStrategy,
} from "@angular/common";
import { inject, Injectable } from "@angular/core";

// What opens over the screen and Back closes alone: the menus, the selects'
// and the fields' lists, and the app's own layers. Not the hints, which go by
// themselves
const materialLayers = [
  ".mat-mdc-menu-panel",
  ".mat-mdc-select-panel",
  ".mat-mdc-autocomplete-visible",
];

// WebKit drops a forward asked while it's still arriving
const forwardDelay = 50;

/** Closes what's open on top, as Escape does, or answers false: nothing is,
 * or a dialog is over it. */
const closeLayer = (
  document: Document,
  appLayers: readonly string[],
): boolean => {
  const layers = [...materialLayers, ...appLayers];
  const top = [
    ...document.querySelectorAll(["mat-dialog-container", ...layers].join()),
  ]
    // The phone's menu left open on a screen that grew (a phone turned)
    .filter((element) => getComputedStyle(element).display !== "none")
    .at(-1);
  if (!top?.matches(layers.join())) return false;
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Escape",
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- Material reads the keyCode alone
      keyCode: 27,
      bubbles: true,
      cancelable: true,
    }),
  );
  return true;
};

/**
 * Closes an open menu or list, or else asks `holds`, on each Back (or
 * Forward) within the app, before the router and the open dialogs hear of
 * it: Material closes every dialog on it, and
 * the router leaves the screen. Where either holds it the browser returns to
 * the history entry it was on, and neither ever knows; `goOn()` then goes
 * where it was going, once the person agrees. Both hear of it from
 * here alone, which a listener on the window couldn't promise: Chrome runs
 * those in the order they were added, capturing or not.
 *
 * It adds no history entry: one per dialog would stay behind as a Forward
 * that leads nowhere, and drop the real ones. What it can't hold is a Back
 * from the app's first entry, which leaves the app with no event here.
 */
@Injectable({ providedIn: "root" })
export class HeldBackStrategy extends PathLocationStrategy {
  /** The app's own layers, as selectors, besides Material's. */
  layers: readonly string[] = [];
  /** Whether to stay: the dialogs' and the changed page's rule
   * (`provideUnsavedChanges`). */
  holds: () => boolean = () => false;

  private readonly _document = inject(DOCUMENT);
  // Older browsers lack it (Safari before 26.2), or have one that doesn't
  // follow the app's entries: dropped once it shows
  private _navigation = (window as { navigation?: Navigation }).navigation;
  // The entry the last move left
  private _left: NavigationHistoryEntry | undefined;
  // While the browser returns: whether it's there, else it's sent again
  private _isBack: (() => boolean) | null = null;
  // Where the last move held was going
  private _wanted: NavigationHistoryEntry | null | undefined;
  private _goesOn = false;

  private readonly _onEntryChange = (
    event: NavigationCurrentEntryChangeEvent,
  ) => {
    this._left = event.from;
  };

  /** Called once, by the `Location` the router and the dialogs share. */
  override onPopState(hear: Parameters<LocationStrategy["onPopState"]>[0]) {
    this._navigation?.addEventListener(
      "currententrychange",
      this._onEntryChange,
    );
    super.onPopState((event) => {
      if (!this._isHeld()) hear(event);
    });
  }

  override ngOnDestroy() {
    this._forget();
    super.ngOnDestroy();
  }

  /** Closes the layer open on top, or answers false: nothing is, or a
   * dialog is over it. */
  closeLayer(): boolean {
    return closeLayer(this._document, this.layers);
  }

  /** Makes the last move held after all, with nothing asked. */
  goOn() {
    this._goesOn = true;
    if (this._wanted) this._travelTo(this._wanted);
    else this.back();
  }

  private _isHeld(): boolean {
    if (!this._isBack) {
      if (this._goesOn) {
        this._goesOn = false;
        return false;
      }
      if (!this.closeLayer() && !this.holds()) return false;
      this._wanted = this._navigation?.currentEntry;
      this._isBack = this._wayBack();
    }
    if (this._isBack()) this._isBack = null;
    return true;
  }

  private _forget() {
    this._navigation?.removeEventListener(
      "currententrychange",
      this._onEntryChange,
    );
    this._navigation = undefined;
    this._left = undefined;
  }

  private _wayBack(): () => boolean {
    const navigation = this._navigation;
    const entry = this._left;
    // The entry left is also the one reached (WebKit 26.0)
    if (entry && navigation?.currentEntry?.key === entry.key) this._forget();
    else if (navigation && entry)
      return () => {
        // Gone (index -1) if the app went elsewhere meanwhile
        if (entry.index < 0 || navigation.currentEntry?.key === entry.key)
          return true;
        // A quick second Back interrupts it, and comes through here again
        this._travelTo(entry);
        return false;
      };
    // With no way to tell which entry it left, it was a Back by one
    this._wanted = null;
    setTimeout(() => {
      this.forward();
    }, forwardDelay);
    let moves = 0;
    return () => moves++ > 0;
  }

  // By its key, as a phone's Back may skip entries
  private _travelTo({ key }: NavigationHistoryEntry) {
    const { committed, finished } = window.navigation.traverseTo(key);
    void Promise.allSettled([committed, finished]);
  }
}
