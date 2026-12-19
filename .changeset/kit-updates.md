---
"@elvis8899/kit-eslint-config": minor
---

`kit-updates`, a command that tells what Dependabot would, without waiting for it: the npm packages and Docker images with a newer version, and the known security problems, less what `.github/dependabot.yml` ignores (the README's "Updates"). In an app, add `"updates": "kit-updates"` to the root `package.json`'s scripts and run `bun run updates`; `kit-updates --reminder`, for the pre-push hook, prints one line at most once a week and never fails or holds a push. It runs on Bun and brings no dependency.
