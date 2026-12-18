---
"@elvis8899/kit-angular": patch
---

`BrowserLogin` never loads the app anew at the page that logs out. A tab there, logging out while another person logged in on another tab, loaded `/logout` again with that person's login and logged them out. It now opens the app's first page instead. An app whose page has another address gives it as `logoutPage` ("/logout" when left out); one whose own `LOAD_APP` did this deletes it.

The page itself should go to the login in its own place in the history (`replaceUrl: true`), and nowhere when `end()` answers false.
