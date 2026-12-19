# @elvis8899/kit-eslint-config

## 0.9.0

### Minor Changes

- cb0ba24: `typescript/no-unnecessary-boolean-literal-compare` without its automatic fix, which turned `done === false` into `!done`, not the same where the value is missing in spite of its type. Oxlint can't keep a rule without its fix, so `kitOxlintConfig` leaves it out of a run with `--fix`, along with the unused disable directives (its own would be unused there), and one without `--fix` tells both. An app's `lint` script and a pre-commit hook that fix run Oxlint again after: `oxlint --fix src && oxlint src`.
- 19befc6: `kit/require-description`, on in `kitOxlintConfig`: every `eslint-disable` and `oxlint-disable` directive says why after `--` (`// eslint-disable-next-line no-console -- the command's output`). The ones without a reason are new errors in an app's lint: write it, or drop the directive.

## 0.8.0

### Minor Changes

- b739b65: `kit-updates`, a command that tells what Dependabot would, without waiting for it: the npm packages and Docker images with a newer version, and the known security problems, less what `.github/dependabot.yml` ignores (the README's "Updates"). In an app, add `"updates": "kit-updates"` to the root `package.json`'s scripts and run `bun run updates`; `kit-updates --reminder`, for the pre-push hook, prints one line at most once a week and never fails or holds a push. It runs on Bun and brings no dependency.

## 0.7.0

No changes in this release.

## 0.6.1

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.0

### Minor Changes

- 4830ee9: Presets for what an app is: `kitOxlintConfig({ preset: "server" })` brings a kit-server app's bans (`@nestjs/*`, `nestjs-pino`, `reflect-metadata`), `noTypeAssertions` and its relaxations (`no-unsafe-member-access` with optional chaining, `no-unused-vars` ignoring `_` names, `no-extraneous-class` and `no-unsafe-class-instance-assignment` off); `{ preset: "angular" }` brings angular-eslint's recommended TypeScript rules (its plugin as a JS plugin; `angular-eslint`, an optional peer, installed), `HttpClient` only through `ApiService`, `**/*.spec.ts` as spec files, names checked in `.ts` and `.html`, the Angular idioms the strict rules refuse and the `app` selectors. The app's options add to a preset's bans, spec files and plugins, and win over its rules. `@elvis8899/kit-eslint-config/angularTemplates`: `kitAngularTemplates()`, the ESLint config for what Oxlint can't parse, angular-eslint's template and accessibility rules on the `.html` files and inline templates (through `createProcessor()`, not the deprecated `processInlineTemplates`). `kitConfig` stays, the ESLint config the Oxlint rules are generated from; the README leads with the presets, installs with `bun add`, and no longer shows a Nest example.

  To migrate an app (nothing breaks if it doesn't):

  - `backend/oxlint.config.mts`: `preset: "server"`, and delete `noTypeAssertions`, the Nest `restrictedImports` and the four rules above; keep `ignores`, `naming` and `overrides`.
  - `frontend/oxlint.config.mts`: `preset: "angular"`, and delete the `angularRules` built from `angular.configs.tsRecommended` (and its `angular-eslint` import), `jsPlugins`, the `HttpClient` path in `restrictedImports`, `"**/*.spec.ts"` from `specFiles`, `extensions` from `naming`, and the rules the preset brings; keep the overrides (the specs' `oxlintRestrictedImports()`, the scripts).
  - `frontend/eslint.config.mts`: `export default kitAngularTemplates();` from `@elvis8899/kit-eslint-config/angularTemplates`.

- c53f4a8: Move every kit package to 0.4.0 together, in every `package.json` that lists one (the backend's, the frontend's and the contracts package's), in one commit, then check `bun pm ls --all` shows one kit-routes: a kit-server 0.4 beside contracts still on kit-routes 0.3 installs two copies of its named contracts' registry, and Swagger's `$ref`s point nowhere. An app on an older version applies every release's migration on the way, 0.3.1's plugin majors included (`@fastify/rate-limit` 11, `@fastify/swagger-ui` 6): the steps are in the repository's `packages/README.md`, "Upgrading an app".

  kit-angular's peer on kit-routes, and kit-angular-testing's on kit-angular and kit-routes, are `^0.4.0`, no longer `>=0.1.0 <1.0.0`: 0.4.0 imports types only kit-routes 0.4.0 has, which with `skipLibCheck` an older one would have turned into `any` without an error. Each later minor moves them with it (`^0.5.0`), so the installer warns until the kit packages match.

## 0.3.1

No changes in this release.

## 0.3.0

### Minor Changes

- ecdd2e7: `@elvis8899/kit-eslint-config/oxlint`: `kitOxlintConfig(options)`, the kit's rules for Oxlint, type-aware through oxlint-tsgolint (TypeScript 7, outside Node's heap), importing neither ESLint nor typescript-eslint, so an app linting with Oxlint alone needs no TypeScript 6. It starts from `oxlintBase`, `kitConfig`'s rules in Oxlint's names (generated from it, a spec checking they match), adds relative imports and the app's banned ones, labels, setters (`kit/no-setters`, from the kit's JS plugin, `@elvis8899/kit-eslint-config/oxlintPlugin`), unused directives and a bare `eslint-disable` (`unicorn/no-abusive-eslint-disable`) as errors, and takes `kitConfig`'s options (Oxlint's names for `rules`, plus `jsPlugins` and `overrides`); `oxlintRestrictedImports` gives the import ban for an override. Every peer is optional now: ESLint's for `kitConfig`, `oxlint` and `oxlint-tsgolint` for the Oxlint entry, `eslint-plugin-check-file` for both. The relative-import ban is now the pattern `regex: "^\\.{1,2}/"`, which Oxlint reads as ESLint does (its globs matched nothing with `["./", "../"]`), and `RestrictedPattern` takes a `regex` instead of a `group`.

## 0.2.1

## 0.2.0

## 0.1.0

### Minor Changes

- The kit's first release. `@elvis8899/kit-routes`: route tables declared once with Zod (`route`, `oneOf`, and the types a client and a server read from a route), the named contracts' registry and their OpenAPI pieces, the wire's helpers (`Timestamp`, `page`, `PageQuery`, `optionalParam`, `QueryString`, `QueryParams`, `Sent`) and the error body, whose details and languages an app adds by declaration merging. `@elvis8899/kit-eslint-config`: `kitConfig`, the flat ESLint config the apps share (typescript-eslint's strict and stylistic type-checked rules with their common relaxations, Prettier, no relative imports, camelCase names), and `noRestrictedImports`.
