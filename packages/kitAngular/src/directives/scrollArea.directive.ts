import {
  afterNextRender,
  computed,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  signal,
} from "@angular/core";

// What Tab stops at: from one of these inside, the arrows already scroll
const focusable =
  ":is(a[href], button, input, select, textarea, [tabindex]):not(:disabled, [tabindex='-1'])";

/**
 * A `.table-scroll` a keyboard can scroll: while its table doesn't fit and
 * holds nothing Tab stops at, the box itself is a stop, named, and the arrows
 * scroll it. One that fits, or whose rows have links or buttons, isn't. For
 * the tables that are only read, by everyone or by those whose rows get no
 * buttons; the name is already translated:
 *
 *   <div [appScrollArea]="'x.title' | translate" class="table-scroll">
 */
@Directive({
  selector: "[appScrollArea]",
  host: {
    "[attr.tabindex]": "isStop() ? 0 : null",
    "[attr.role]": "isStop() ? 'group' : null",
    "[attr.aria-label]": "isStop() ? appScrollArea() : null",
  },
})
export class ScrollAreaDirective {
  /** What the area is called once Tab stops at it. */
  readonly appScrollArea = input.required<string>();

  private readonly _box =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly _overflows = signal(false);
  private readonly _holdsStop = signal(false);
  readonly isStop = computed(() => this._overflows() && !this._holdsStop());

  constructor() {
    // The table changes size with its rows, the box with the window
    const resized = new ResizeObserver(() => this._measure());
    // Buttons may come, go or be disabled without changing any size
    const changed = new MutationObserver(() => this._look());
    afterNextRender(() => {
      [this._box, ...this._box.children].forEach((element) =>
        resized.observe(element),
      );
      changed.observe(this._box, {
        childList: true,
        subtree: true,
        attributeFilter: ["disabled", "href", "tabindex"],
      });
      this._look();
    });
    inject(DestroyRef).onDestroy(() => {
      resized.disconnect();
      changed.disconnect();
    });
  }

  private _measure() {
    const box = this._box;
    // A pixel may be only the sizes' rounding
    this._overflows.set(
      box.scrollWidth > box.clientWidth + 1 ||
        box.scrollHeight > box.clientHeight + 1,
    );
  }

  private _look() {
    this._holdsStop.set(this._box.querySelector(focusable) !== null);
  }
}
