---
"@elvis8899/kit-angular": patch
---

`BusyDirective` (`button[appBusy]`) is an entry of its own, `@elvis8899/kit-angular/busy`, still exported by `/material`. A dialog or a page in the first bundle imports it from there, and the menus, hints and progress bar of `/material` stay out of it. An app that kept its own copy for that deletes it.
