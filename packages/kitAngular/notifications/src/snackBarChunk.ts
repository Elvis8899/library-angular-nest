import { InjectionToken, type Type } from "@angular/core";
import type { MatSnackBar } from "@angular/material/snack-bar";

/** Material's snackbar, a chunk of its own; the kit's specs fail it. */
export const SNACK_BAR_CHUNK = new InjectionToken<
  () => Promise<Type<MatSnackBar>>
>("SNACK_BAR_CHUNK", {
  providedIn: "root",
  factory: () => () =>
    import("@angular/material/snack-bar").then((chunk) => chunk.MatSnackBar),
});
