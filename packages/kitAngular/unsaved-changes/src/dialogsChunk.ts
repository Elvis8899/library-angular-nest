import { InjectionToken } from "@angular/core";

/** The dialogs, loaded apart from the first bundle; the kit's specs fail
 * them. */
export const DIALOGS_CHUNK = new InjectionToken<
  () => Promise<typeof import("@elvis8899/kit-angular/dialogs")>
>("DIALOGS_CHUNK", {
  providedIn: "root",
  factory: () => () => import("@elvis8899/kit-angular/dialogs"),
});
