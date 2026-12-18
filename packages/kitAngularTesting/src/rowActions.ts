import { ApplicationRef } from "@angular/core";
import type { Spectator } from "./spectator";

type Clicks = Pick<Spectator<unknown>, "click" | "inject" | "query">;

const rowOf = (spectator: Clicks, row: string | Element) =>
  typeof row === "string" ? spectator.query(row) : row;

// The row, for an error's message
const named = (row: string | Element) =>
  typeof row === "string" ? row : row.outerHTML.slice(0, 80);

const openMenu = (spectator: Clicks, row: string | Element) => {
  const more = rowOf(spectator, row)?.querySelector("button[name='more']");
  if (!more) {
    throw new Error(`No ⋮ (button[name='more']) in ${named(row)}`);
  }
  spectator.click(more);
  spectator.inject(ApplicationRef).tick();
  // The open menu's panel, by the trigger's aria-controls: a menu closed
  // earlier may still be in the overlay, finishing its exit
  const panel = document.getElementById(more.getAttribute("aria-controls")!);
  return panel!.querySelectorAll<HTMLElement>("[mat-menu-item]");
};

/**
 * The names of the items a row's ⋮ menu (kit-angular's app-row-actions) offers, opening
 * it; none when the row has no ⋮. `row` is the row's element or a selector.
 *
 *   expect(rowActionNames(spectator, "tr[data-id='1']")).toEqual(["edit", "remove"]);
 */
export const rowActionNames = (spectator: Clicks, row: string | Element) => {
  if (!rowOf(spectator, row)?.querySelector("button[name='more']")) return [];
  const items = [...openMenu(spectator, row)];
  // Closed again, so the next row's ⋮ opens: by the newest backdrop, since
  // an earlier component's may still be in the overlay, never detached
  [...document.querySelectorAll<HTMLElement>(".cdk-overlay-backdrop-showing")]
    .at(-1)
    ?.click();
  spectator.inject(ApplicationRef).tick();
  return items.map((item) => item.getAttribute("name"));
};

/** Picks the item named `name` from a row's ⋮ menu. */
export const clickRowAction = (
  spectator: Clicks,
  row: string | Element,
  name: string,
) => {
  const item = [...openMenu(spectator, row)].find(
    (each) => each.getAttribute("name") === name,
  );
  if (!item) {
    throw new Error(`No "${name}" in the ⋮ menu of ${named(row)}`);
  }
  spectator.click(item);
  spectator.inject(ApplicationRef).tick();
};
