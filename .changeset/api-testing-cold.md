---
"@elvis8899/kit-angular-testing": minor
---

`apiTesting()` sends a call only when it's subscribed to, as `HttpClient` does: until then it isn't kept (`sent`, `lastSent`, `lastOptions`, `routes`), answered, nor given to its mock (`fn`), and each subscription sends it again. A screen that makes a call and forgets to subscribe, which saves nothing, passed its spec; now it fails. A call to a route without an answer still throws at once.

What an app changes: a spec that calls `api.service` (or a service of its own) and checks `api.sent(…)` without subscribing subscribes first (`await firstValueFrom(call)`); one that fails on a screen found a request that is never sent. A call subscribed to twice (two `async` pipes, a `toSignal` beside a `subscribe`) now counts twice, as it's sent twice.
