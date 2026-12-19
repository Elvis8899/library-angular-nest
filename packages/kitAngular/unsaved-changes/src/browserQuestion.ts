import { DOCUMENT, inject, Injectable } from "@angular/core";
import {
  ɵChangedPage,
  ɵHeldBackStrategy,
  ɵOPEN_DIALOGS,
  ɵtellsItsChanges,
} from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslateService } from "@ngx-translate/core";

const dialogTag = "mat-dialog-container";

/**
 * The question before changes are dropped, in the browser's own `confirm()`:
 * what `provideUnsavedChanges` asks with until `/dialogs` loads, and for
 * good when it can't. It knows Material's dialogs by what they draw, since
 * importing them would put them in the first bundle.
 */
@Injectable({ providedIn: "root" })
export class BrowserQuestion {
  private readonly _document = inject(DOCUMENT);
  private readonly _translate = inject(TranslateService);
  private readonly _texts = injectKitTexts().unsavedChanges;
  private readonly _page = inject(ɵChangedPage);
  private readonly _back = inject(ɵHeldBackStrategy);
  private readonly _dialogs = inject(ɵOPEN_DIALOGS);
  // The dialogs something was typed or picked in
  private readonly _touched = new WeakSet<Element>();

  /** Asks on Escape, on a click outside a dialog and on Back, until the
   * function it returns is called. */
  start(): () => void {
    this._back.holds = this._holdsBack;
    // On the window, capturing: before Material hears of them
    const view = this._document.defaultView as Window;
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const dismissed = (event: Event) => {
      const dialog = this._topDialog();
      if (!dialog || this._leaves(dialog)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const touch = (event: Event) => {
      const dialog = (event.target as Element).closest(dialogTag);
      if (dialog) this._touched.add(dialog);
    };
    view.addEventListener("input", touch, options);
    view.addEventListener("change", touch, options);
    view.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") dismissed(event);
      },
      options,
    );
    view.addEventListener(
      "click",
      (event) => {
        const target = event.target as Element;
        if (target.matches(".cdk-overlay-backdrop")) dismissed(event);
        // A list's option is drawn outside the dialog it's picked in
        else if (target.closest("[role=option]")) {
          const dialog = this._openDialogs().at(-1);
          if (dialog) this._touched.add(dialog);
        }
      },
      options,
    );
    return () => {
      listeners.abort();
    };
  }

  // Agreed, the browser goes on: Material closes the dialogs and the router
  // leaves the page
  private readonly _holdsBack = (): boolean => {
    const dialogs = this._openDialogs();
    const top = dialogs.at(-1);
    if (top && dialogs.some((dialog) => this._isChanged(dialog))) {
      if (this._isSaving(top) || !this._confirm(this._texts.dialog))
        return true;
    }
    if (!this._page.isChanged()) return false;
    if (!this._confirm(this._texts.page)) return true;
    this._page.discard(this._page.shown);
    return false;
  };

  private _openDialogs(): Element[] {
    return [
      ...this._document.querySelectorAll(
        `${dialogTag}:not(.mdc-dialog--closing)`,
      ),
    ];
  }

  // The dialog a dismissal reaches: none while a list or a calendar is open
  // over it
  private _topDialog(): Element | null {
    const overlays = [
      ...this._document.querySelectorAll(
        ".cdk-overlay-container > :not(.cdk-overlay-backdrop)",
      ),
    ].filter((overlay) => !overlay.querySelector("mat-snack-bar-container"));
    const dialog = overlays
      .at(-1)
      ?.querySelector(`${dialogTag}:not(.mdc-dialog--closing)`);
    return dialog && !dialog.querySelector(".cdk-overlay-popover")
      ? dialog
      : null;
  }

  // Whether a dismissal may reach the dialog. One only its buttons close
  // ignores it anyway
  private _leaves(dialog: Element): boolean {
    return (
      !!this._dialogs.get(dialog.id)?.ref.disableClose ||
      this._isSaving(dialog) ||
      !this._isChanged(dialog) ||
      this._confirm(this._texts.dialog)
    );
  }

  private _isChanged(dialog: Element): boolean {
    const known = this._dialogs.get(dialog.id);
    if (ɵtellsItsChanges(known?.screen))
      return known.screen.hasUnsavedChanges();
    // What isn't a `StronglyTypedDialog` can't be asked: a change it would
    // tell is taken from what was typed or picked in it
    return (
      dialog.querySelector(".ng-dirty") !== null ||
      (!known && this._touched.has(dialog))
    );
  }

  private _isSaving(dialog: Element): boolean {
    return dialog.querySelector("[aria-busy=true]") !== null;
  }

  private _confirm(text: string): boolean {
    const said = [this._texts.title, text].map(
      (key) => this._translate.instant(key) as string,
    );
    return (this._document.defaultView as Window).confirm(said.join("\n\n"));
  }
}
