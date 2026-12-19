---
"@elvis8899/kit-angular": minor
"@elvis8899/kit-angular-testing": minor
---

Saving, printing and Excel files, two new entries that nothing in the first bundle needs (the README's "Files and printing"):

- `@elvis8899/kit-angular/files`: `saveFile`, `openFile`, `printDocument`, `drawnPrintDocument`, `printAs`, `escapeHtml`. No peer of its own;
- `@elvis8899/kit-angular/xlsx`, with the optional peer `fflate` (`^0.8.2`), which an app that imports it installs: `saveSheets`, `sheetOf`, `dayCell`, `momentCell`, `writeXlsx`, `readXlsx`. What starts with `=`, `+`, `-` or `@` stays text;
- `/i18n`: `dayFormat` and `momentFormat`, the `date` pipe's days and moments for text built in TypeScript;
- kit-angular-testing: `catchSavedFiles`, the files a spec's screens saved.
