---
"@elvis8899/kit-server": patch
---

- `serveApi({ secretPages: ["/invites/:token"] })` names the app's pages whose address holds a secret: the request log hides their parameters in `Referer`, however short. Without it, as before, only segments of 16 characters or more are;
- `@elvis8899/kit-server/audit` exports `auditEntryOf`, what a command's entry is made of, and its `AuditedCommand`;
- the README's `ClaimCheck` example compiles: a header may be a list.
