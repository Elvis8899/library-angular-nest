---
"@elvis8899/kit-eslint-config": minor
---

Presets for what an app is: `kitOxlintConfig({ preset: "server" })` brings a kit-server app's bans (`@nestjs/*`, `nestjs-pino`, `reflect-metadata`), `noTypeAssertions` and its relaxations (`no-unsafe-member-access` with optional chaining, `no-unused-vars` ignoring `_` names, `no-extraneous-class` and `no-unsafe-class-instance-assignment` off); `{ preset: "angular" }` brings angular-eslint's recommended TypeScript rules (its plugin as a JS plugin; `angular-eslint`, an optional peer, installed), `HttpClient` only through `ApiService`, `**/*.spec.ts` as spec files, names checked in `.ts` and `.html`, the Angular idioms the strict rules refuse and the `app` selectors. The app's options add to a preset's bans, spec files and plugins, and win over its rules. `@elvis8899/kit-eslint-config/angularTemplates`: `kitAngularTemplates()`, the ESLint config for what Oxlint can't parse, angular-eslint's template and accessibility rules on the `.html` files and inline templates (through `createProcessor()`, not the deprecated `processInlineTemplates`). `kitConfig` stays, the ESLint config the Oxlint rules are generated from; the README leads with the presets, installs with `bun add`, and no longer shows a Nest example.

To migrate an app (nothing breaks if it doesn't):

- `backend/oxlint.config.mts`: `preset: "server"`, and delete `noTypeAssertions`, the Nest `restrictedImports` and the four rules above; keep `ignores`, `naming` and `overrides`.
- `frontend/oxlint.config.mts`: `preset: "angular"`, and delete the `angularRules` built from `angular.configs.tsRecommended` (and its `angular-eslint` import), `jsPlugins`, the `HttpClient` path in `restrictedImports`, `"**/*.spec.ts"` from `specFiles`, `extensions` from `naming`, and the rules the preset brings; keep the overrides (the specs' `oxlintRestrictedImports()`, the scripts).
- `frontend/eslint.config.mts`: `export default kitAngularTemplates();` from `@elvis8899/kit-eslint-config/angularTemplates`.
