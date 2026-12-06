---
"@elvis8899/kit-angular": patch
---

Docs:

- The reads in flight are kept per injector since 0.4.0, so a spec that builds the app's providers (an `appConfig` spec) and ends with `HttpTestingController.verify()` sees the reads its startup sent, and expects or flushes them first. The 0.4.0 note that said an app changes nothing is corrected.
- An app's `renewals` override is typed `SessionRecovery["renewals"]`, so its keys are still checked against the app's error codes (the README's example).
