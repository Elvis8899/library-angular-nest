---
"@elvis8899/kit-angular": minor
---

`isApiRefusal(error)`: whether an error is the API's refusal as the error interceptor passes it on (its body, with a `code`), unlike a request that never reached it, after which the session may go on. A live-updates client that refreshes before connecting again ends the session only on the API's refusal: `if (isApiRefusal(error)) session.end()`. The apps' copies (`liveUpdates.service.ts`' private `isApiRefusal`, in the seed, Grupo Terra and Quintal) go for it.
