---
"@elvis8899/kit-angular": patch
---

`/dialogs` exports `OpenDialogs`, what `provideUnsavedChanges` knows of the open dialogs and layers, for what leaves the screen by the app's own doing (a notification tapped): `isChanged(ref)`, `isSaving(ref)` and `closeLayer()`, which closes the app's `layers` too.
