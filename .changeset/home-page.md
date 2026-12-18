---
"@elvis8899/kit-angular": patch
---

`BrowserLogin` takes `homePage`, where it loads the app anew instead of the page that logs out: "/" when left out. An app whose "/" isn't the first page of who's logged in gives its own (`super({ …, homePage: "/home" })`).
