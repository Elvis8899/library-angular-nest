import { InjectionToken } from "@angular/core";

/** What's asked of an open dialog by whom can't import Material. */
export interface OpenDialog {
  readonly screen: unknown;
  readonly ref: { readonly disableClose: boolean | undefined };
}

/** The open dialogs that are `StronglyTypedDialog`s, by their id: what
 * `/unsaved-changes` knows of them while `/dialogs` hasn't loaded. */
export const OPEN_DIALOGS = new InjectionToken<Map<string, OpenDialog>>(
  "OPEN_DIALOGS",
  { providedIn: "root", factory: () => new Map() },
);
