---
"@elvis8899/kit-angular-testing": minor
---

`apiTesting()` stands in for kit-angular's new `ApiService.downloadPost`: a POST `content` route answers a `Blob` as a GET one does, and its calls are kept like the others', so a screen's spec answers its preview with `api.answer("POST documents/preview", ({ body }) => new Blob([…]))` or `api.fn("POST documents/preview")` instead of mocking a service of its own.
