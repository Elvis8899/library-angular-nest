import {
  afterNextRender,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  untracked,
} from "@angular/core";
import { injectIsSmallScreen } from "@elvis8899/kit-angular";

const cellsOf = (row: Element) => [
  ...row.querySelectorAll<HTMLTableCellElement>(":scope > td, :scope > th"),
];

const spanOf = (cell: Element) => Number(cell.getAttribute("colspan") ?? 1);

/** A heading's shown text: without its ⓘ's icon name, nor what only screen
 * readers get (the actions column's). */
const headingText = (cell: Element): string =>
  [...cell.querySelectorAll("app-info-hint, .visually-hidden")]
    .reduce(
      (text, hint) => text.replace(hint.textContent, ""),
      cell.textContent,
    )
    .trim();

/** Each column's name, by the index a cell spanning columns takes. */
const columnNames = (table: HTMLTableElement): string[] => {
  const last = [...table.querySelectorAll(":scope > thead > tr")].at(-1);
  return last
    ? cellsOf(last).flatMap((cell) =>
        Array<string>(spanOf(cell)).fill(headingText(cell)),
      )
    : [];
};

/** Names each body and footer cell after its column (`data-label`). */
const labelCells = (table: HTMLTableElement) => {
  const names = columnNames(table);
  table
    .querySelectorAll(":scope > tbody > tr, :scope > tfoot > tr")
    .forEach((row) => {
      let column = 0;
      cellsOf(row).forEach((cell) => {
        const span = spanOf(cell);
        const name = span === 1 ? (names[column] ?? "") : "";
        column += span;
        if (!name) cell.removeAttribute("data-label");
        else if (cell.dataset["label"] !== name) cell.dataset["label"] = name;
      });
    });
};

/**
 * A `.data-table` that turns into cards on a phone when it doesn't fit: each
 * row a card, each cell a line named after its column (the `stacked` class,
 * styled with `.data-table` in the kit's styles), instead of columns cut off at the right. A
 * table that fits stays a table, and so does any on a larger screen:
 *
 *   <table appStackable class="data-table">
 *
 * A table whose columns have fixed widths always fits: `[stackBelow]` is the
 * width of its box, in px, below which it's cards on any screen.
 */
@Directive({ selector: "table[appStackable]" })
export class StackableDirective {
  readonly stackBelow = input(0);

  private readonly _table =
    inject<ElementRef<HTMLTableElement>>(ElementRef).nativeElement;
  private readonly _isSmallScreen = injectIsSmallScreen();

  constructor() {
    // Rows come and go with the data: their cells are named again. The
    // directive's own changes are attributes, which it doesn't watch
    const changes = new MutationObserver(() => this._update());
    // Its box gets another width with the window, the sidebar or a tab shown
    const resized = new ResizeObserver(() => this._update());
    afterNextRender(() => {
      changes.observe(this._table, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      resized.observe(this._table.parentElement!);
      this._update();
    });
    effect(() => {
      this._isSmallScreen();
      untracked(() => this._update());
    });
    inject(DestroyRef).onDestroy(() => {
      changes.disconnect();
      resized.disconnect();
    });
  }

  private _update() {
    labelCells(this._table);
    // None out of the page, or in a hidden tab: it stays as it is until shown
    const room = this._table.parentElement?.clientWidth ?? 0;
    if (!room) return;
    // Measured as a table: as cards it always fits
    this._table.classList.remove("stacked");
    const tooWide = this._isSmallScreen() && this._table.offsetWidth > room;
    if (tooWide || room < this.stackBelow())
      this._table.classList.add("stacked");
  }
}
