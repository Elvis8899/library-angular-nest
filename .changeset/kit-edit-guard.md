---
"@elvis8899/kit-routes": minor
"@elvis8899/kit-server": minor
"@elvis8899/kit-angular-testing": minor
---

A guard against a save over someone else's change (kit-server's README, "Edits over someone else's change"). `editGuard({ changed })`, made once with the app's error, gives `editedForm(Request)<Record>({ … })`, the fields an edit form covers, whose `fingerprint` the record's answer carries and whose `guard` refuses a save when they're no longer what the form opened; `takeAsRead`, for the write that takes the row only as read, and `ifAsRead` for its fake. kit-routes' `editFingerprint` and `editQuery` carry the fingerprint; `editGuardCases` and `savedAsReadProblems` (`/testing`) and kit-angular-testing's `expectStaysWhenRefused` are its specs. Nothing changes for an app that doesn't use it.

An app bringing the guard to screens people have open takes their saves without a fingerprint for one deploy: `acceptMissing: true` and `editQuery(…).partial()`, both gone in the next. An app with the same guard of its own keeps the fingerprints its open tabs hold: what's hashed is the same. It deletes its copy, makes its guard from `editGuard`, and:

- `guardIn(opened, before, recordOf)` is `guard(opened, before, recordOf)`;
- `ifAsRead` takes the revision held, `this.rows.get(id)?.updatedAt`, not the row;
- a form that doesn't cover its request doesn't load, so a spec that checks it goes.
