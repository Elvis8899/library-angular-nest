import { DOCUMENT } from "@angular/common";
import { afterNextRender, ElementRef, inject, Injector } from "@angular/core";

// Angular's class for a control with an error, and a field's own mark for
// one its control doesn't hold (a line over a total its lines share)
const invalid = ".ng-invalid, [data-invalid]";

// Any control's element, a group's too, and the box of a field
const control = ".ng-pristine, .ng-dirty";

const focusable =
  ":is(input, select, textarea, button, [tabindex]):not(:disabled, [tabindex='-1'])";

const holdsNone = (selector: string) => (element: HTMLElement) =>
  element.querySelector(selector) === null;

/** Gives a field the focus with its suggestions closed, since they would
 * cover why it's wrong: Material's autocomplete opens them on `focusin`,
 * which is kept from it here. A tap, typing and the arrows open them. */
const focusClosed = (field: HTMLElement, host: HTMLElement) => {
  const keep = (event: Event) => {
    event.stopPropagation();
  };
  host.addEventListener("focusin", keep, true);
  field.focus({ preventScroll: true });
  host.removeEventListener("focusin", keep, true);
};

/**
 * Takes who saves a form it refuses to what's wrong: scrolls to the first
 * invalid field of the component's, in the document's order, and gives it
 * the focus. To call where the save stops, after `markAllAsTouched()`:
 *
 *   private readonly _showFirstInvalid = injectShowFirstInvalid();
 *   if (this.form.invalid) return this._showFirstInvalid();
 *
 * The field goes to the middle of what scrolls, clear of a bar stuck to
 * its top or bottom, and at once for who asks for less motion. A select
 * (`app-search-select` too) and a field with suggestions take the focus
 * without opening, so the error shows. An error a group holds shows at the
 * field carrying `data-invalid`, or else at the group's first field.
 * Focusing changes no value, nor marks the form dirty.
 */
export const injectShowFirstInvalid = (): (() => void) => {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const window = inject(DOCUMENT).defaultView;
  const injector = inject(Injector);

  const show = () => {
    const wrong = [...host.querySelectorAll<HTMLElement>(invalid)];
    // The fields first: a group is invalid with any of them, also where
    // it's bound again around others that are all right
    const field =
      wrong.find(holdsNone(control)) ?? wrong.find(holdsNone(invalid));
    if (!field) return;
    const target = field.matches(focusable)
      ? field
      : field.querySelector<HTMLElement>(focusable);
    const calm = window?.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // With its label and its error
    ((target ?? field).closest("mat-form-field") ?? field).scrollIntoView({
      behavior: calm ? "auto" : "smooth",
      block: "center",
    });
    if (target) focusClosed(target, host);
  };

  // Once the errors are drawn, which move what's below them
  return () => {
    afterNextRender(show, { injector });
  };
};
