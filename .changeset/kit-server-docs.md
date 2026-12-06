---
"@elvis8899/kit-server": patch
---

Docs:

- Announce `ended` as well as `accessChanged` (`announce: (userIds, { except }) => accessChanged(userIds, except?.sid)`): a tab still on a frontend from before the sockets closed hears of an ended session only from the event, refreshes, is refused and shows its re-login at once. The 0.4.0 notes that offered announcing only `accessChanged` are corrected.
- `AccessVersionStore.versionsOf` reads across tenants: a socket's handshake has no request context, so an app whose client scopes reads by tenant reads the versions outside that scope.
- The `findPortBindings` and `moduleExports` examples give their template `import()` a `/* @vite-ignore */` comment, which Vite (Vitest) otherwise warns about.
- `attemptLimit`'s counters are keyed `name:ip:fields…`, each field lowercased, and `name:ip` without key fields.
