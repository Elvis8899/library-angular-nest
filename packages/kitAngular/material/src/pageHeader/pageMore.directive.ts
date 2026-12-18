import { Directive, ElementRef, inject } from "@angular/core";
import { injectIsSmallScreen } from "@elvis8899/kit-angular";

/**
 * A page header's secondary action (`<button appPageMore …>` among the
 * `pageActions`): on a phone it hides, and the header lists it in its ⋮ menu,
 * under the same icon and label, so the toolbar keeps to one row. Choosing
 * it there clicks the button itself, so its handler, link or tooltip-free
 * behaviour is the same. Not for a button that opens a menu of its own.
 */
@Directive({
  selector: "[appPageMore]",
  // Inline, to outrank the display of the button's own styles
  host: { "[style.display]": "folded() ? 'none' : null" },
})
export class PageMoreDirective {
  private readonly _element =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly folded = injectIsSmallScreen();

  /** Its label, without its icon's name. */
  label(): string {
    const icons = [...this._element.querySelectorAll("mat-icon")];
    return icons
      .reduce(
        (text, icon) => text.replace(icon.textContent, ""),
        this._element.textContent,
      )
      .replace(/\s+/g, " ")
      .trim();
  }

  icon(): string | null {
    return this._element.querySelector("mat-icon")?.textContent.trim() || null;
  }

  disabled(): boolean {
    return (
      this._element.hasAttribute("disabled") ||
      this._element.getAttribute("aria-disabled") === "true"
    );
  }

  click(): void {
    this._element.click();
  }
}
