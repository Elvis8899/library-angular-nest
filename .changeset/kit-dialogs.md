---
"@elvis8899/kit-angular": minor
"@elvis8899/kit-angular-testing": minor
---

The dialogs' pieces, in `@elvis8899/kit-angular/material` (the README's "Dialogs"): `StronglyTypedDialog`, `TypedDialog` and `opener` with what it answers (`saved`, `valueOr`, `valueOrNull`, `closed`), `ConfirmDialog` (with `details`, its dismiss saying Back), and the changes not saved: `provideUnsavedChanges({ layers })`, which asks before a click outside, Escape or Back drops what was changed in a dialog or on a page, with the `unsavedChangesGuard` and `HasUnsavedChanges` the routes use. kit-angular-testing has `rowActionNames` and `clickRowAction` for `app-row-actions`.

An app deletes its copies, gives `KitTexts.unsavedChanges` its texts and puts `provideUnsavedChanges()` in its config, naming its own layers that close on Escape. To leave without asking once the login ended, it provides `{ provide: BrowserLogin, useExisting: CredentialsService }`. `.destructive` in an app's theme is needed only for its own buttons.
