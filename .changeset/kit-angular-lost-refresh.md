---
"@elvis8899/kit-angular": patch
---

A refresh lost on the way no longer ends the session. After a 401, `errorInterceptor` took any failure of the session's refresh as an ended session, so with no connection, a proxy's 502 or a 500 the app asked for a login again (`loginAgain`) or went to the login page (`end`) while the session was still valid. It does so now only when the API refused the refresh: a 401, or another 4xx with its JSON. After any other failure (no answer, a proxy's page, a 5xx even with a code, a 408 or 429) the login stays, the request fails with the refresh's error (`unknownError()`, or the API's) instead of its own 401, and the next request refreshes again. A login another tab ended still ends the session.

`isApiRefusal(error)` is false for the API's own failures: kit-server's 500 for a database error has a code (`unknown`) and passed for a refusal, which ended the session in a live-updates client that refreshes.

An app that has its own `isApiRefusal` takes the kit's, since the copies have the same fault.
