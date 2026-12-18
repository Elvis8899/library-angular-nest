import { DOCUMENT } from "@angular/common";
import { Directive, ElementRef, inject } from "@angular/core";

/**
 * A field whose content is selected when it takes the focus, so what's
 * typed replaces it: a quantity that starts at 0 doesn't become 035 or 350.
 * A tap places the cursor after the focus, dropping the selection, so the
 * click that ends it selects again; a later tap on the field places the
 * cursor as usual. It only selects: the field's value and its form's state
 * stay as they were.
 *
 *   <input appSelectOnFocus formControlName="qty" matInput type="number" />
 */
@Directive({
  selector: "input[appSelectOnFocus]",
  host: {
    "(pointerdown)": "pressed()",
    "(focus)": "focused()",
    "(click)": "released()",
    "(blur)": "blurred()",
  },
})
export class SelectOnFocusDirective {
  private readonly _input =
    inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private readonly _document = inject(DOCUMENT);

  // The press under way is the one that gives it the focus
  private _entering = false;
  // The window lost the focus, not the field: coming back goes on typing
  private _away = false;

  pressed() {
    this._entering = !this._isActive();
  }

  focused() {
    if (!this._away) this._input.select();
    this._away = false;
  }

  released() {
    if (this._entering) this._input.select();
    this._entering = false;
  }

  blurred() {
    this._away = this._isActive();
  }

  private _isActive(): boolean {
    return this._document.activeElement === this._input;
  }
}
