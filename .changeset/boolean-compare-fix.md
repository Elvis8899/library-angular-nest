---
"@elvis8899/kit-eslint-config": minor
---

`typescript/no-unnecessary-boolean-literal-compare` without its automatic fix, which turned `done === false` into `!done`, not the same where the value is missing in spite of its type. Oxlint can't keep a rule without its fix, so `kitOxlintConfig` leaves it out of a run with `--fix`, along with the unused disable directives (its own would be unused there), and one without `--fix` tells both. An app's `lint` script and a pre-commit hook that fix run Oxlint again after: `oxlint --fix src && oxlint src`.
