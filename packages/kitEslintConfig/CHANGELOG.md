# @elvis8899/kit-eslint-config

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
