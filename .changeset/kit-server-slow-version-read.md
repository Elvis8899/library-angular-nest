---
"@elvis8899/kit-server": patch
---

`AccessVersions` no longer lets a slow read put back a version a write replaced. For a login not held yet (after the API restarts), a request's check that started reading before a deactivation, a logout or a new password, and answered after it, held the old version again, so the revoked access tokens passed until they expired or another token of that login was checked. Reads now count in the order they started: what a later one found stays, a deleted login included. An app changes nothing.
