---
"@elvis8899/kit-angular": patch
---

`provideUnsavedChanges` is in an entry of its own too, `@elvis8899/kit-angular/unsaved-changes`, which loads the question and Material's dialog after the first page. Until they load, and in a tab where they can't, the browser's own `confirm()` asks in the same words. An app whose first bundle opens no dialog imports it from there and adopts it for 1 kB instead of 180; `/dialogs`' stays as it is, for the others and for what reads `MAT_DIALOG_DEFAULT_OPTIONS`.
