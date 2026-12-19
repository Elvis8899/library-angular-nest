---
"@elvis8899/kit-eslint-config": minor
---

`kit/require-description`, on in `kitOxlintConfig`: every `eslint-disable` and `oxlint-disable` directive says why after `--` (`// eslint-disable-next-line no-console -- the command's output`). The ones without a reason are new errors in an app's lint: write it, or drop the directive.
