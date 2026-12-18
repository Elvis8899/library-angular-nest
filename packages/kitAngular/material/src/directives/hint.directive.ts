import { Directive, ElementRef, inject } from "@angular/core";
import { MatTooltip } from "@angular/material/tooltip";

/**
 * A short explanation of the element it's on (a status chip, a word whose
 * meaning isn't obvious), already translated: a tooltip that opens on hover
 * and keyboard focus, as `matTooltip` does, and also on a click or a tap,
 * which a phone needs (`matTooltip` alone opens there only on a long press).
 * A second click, a tap elsewhere or Escape closes it. The element becomes
 * focusable, and the tooltip its accessible description. `app-info-hint` is
 * the ⓘ button that carries one beside a title or a field.
 *
 *   <span class="chip" [appHint]="resultHelp[stop.result] | translate">…</span>
 */
@Directive({
  selector: "[appHint]",
  hostDirectives: [
    {
      directive: MatTooltip,
      inputs: ["matTooltip: appHint", "matTooltipPosition: appHintPosition"],
    },
  ],
  host: {
    class: "has-hint",
    style: "cursor: help",
    tabindex: "0",
    "(click)": "toggle()",
    "(mouseleave)": "clicked = false",
    "(document:pointerdown)": "closeOutside($event)",
  },
})
export class HintDirective {
  private readonly _tooltip = inject(MatTooltip);
  private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Whether the last click opened it: the next one closes it. */
  clicked = false;

  constructor() {
    // The tap opens it, not a long press, which would also stop the page
    // from scrolling under a finger on the element
    this._tooltip.touchGestures = "off";
  }

  toggle() {
    if (this.clicked && this._tooltip._isTooltipVisible()) {
      this._tooltip.hide(0);
      this.clicked = false;
      return;
    }
    this._tooltip.show(0);
    this.clicked = true;
  }

  /** A tap or a click anywhere else closes it. */
  closeOutside(event: Event) {
    if (
      event.target instanceof Node &&
      this._element.nativeElement.contains(event.target)
    )
      return;
    if (this._tooltip._isTooltipVisible()) this._tooltip.hide(0);
    this.clicked = false;
  }
}
