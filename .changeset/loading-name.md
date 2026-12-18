---
"@elvis8899/kit-angular": patch
---

The progress bars of `*appLoaded` (`app-load-state`) and `app-customized-table` have a name for screen readers: `KitTexts.loading`, "Loading". It's optional, so an app that doesn't give it yet compiles as before, its bars without a name. An app that kept its own copies of these for the name gives the key and deletes them.
