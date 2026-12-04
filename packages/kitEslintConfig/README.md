# @elvis8899/kit-eslint-config

The flat ESLint config the kit's apps share, as a factory: ESLint's recommended rules, typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked` with the relaxations the apps agree on, Prettier, no relative imports (path aliases instead), and camelCase file and folder names with a role suffix (`createUser.command.ts`).

```bash
yarn add -D @elvis8899/kit-eslint-config eslint @eslint/js typescript-eslint eslint-plugin-check-file eslint-plugin-prettier eslint-config-prettier prettier
```

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## Usage

```ts
// eslint.config.mts
import { kitConfig, noRestrictedImports } from "@elvis8899/kit-eslint-config";
import { defineConfig } from "eslint/config";

export default defineConfig(
  kitConfig({
    tsconfigRootDir: import.meta.dirname,
    ignores: ["prisma/generated/**", "coverage/**"],
    noTypeAssertions: true,
    restrictedImports: {
      paths: [{ name: "@nestjs/cqrs", message: "Import from @shared/utils/application/cqrs." }],
    },
    untypedFiles: ["**/*.{js,mjs,d.ts}"],
    naming: { roots: ["src", "test", "scripts"] },
    rules: { "@typescript-eslint/no-extraneous-class": "off" },
  }),
  {
    // The one file that wraps @nestjs/cqrs: relative imports stay banned
    files: ["src/shared/utils/application/cqrs.ts"],
    rules: { "no-restricted-imports": noRestrictedImports() },
  },
);
```

An Angular app passes angular-eslint's configs and processor, and its spec files:

```ts
kitConfig({
  tsconfigRootDir: import.meta.dirname,
  files: ["**/*.ts"],
  extends: [...angular.configs.tsRecommended],
  processor: angular.processInlineTemplates,
  specFiles: ["**/*.spec.ts"],
  restrictedImports: {
    paths: [{ name: "@angular/common/http", importNames: ["HttpClient"], message: "Call the API with ApiService." }],
  },
  naming: { roots: ["src"], extensions: ["ts", "html"], ignores: ["src/i18n/*-*.ts"] },
});
```

## What every app gets

- `eslint.configs.recommended`, `tseslint.configs.strictTypeChecked` and `stylisticTypeChecked`, with `projectService` from `tsconfigRootDir`; then the app's `extends`; then `eslint-plugin-prettier/recommended` (which includes `eslint-config-prettier`).
- `no-console`: an error (an app turns it off for its scripts).
- `@typescript-eslint/prefer-nullish-coalescing` ignores strings: `text.trim() || null`, an empty text meaning none.
- `@typescript-eslint/prefer-optional-chain` off: its rewrite of `x === null || x.y === null` (`x?.y === null`) is false for a null `x`.
- `no-restricted-syntax`: no labels, no `with`, no property setters.
- `no-restricted-imports`: no relative imports (`./`, `../`, as the pattern `regex: "^\\.{1,2}/"`, which Oxlint reads too), plus the app's `restrictedImports` (`paths`, and `patterns` by `group` or `regex`).

## Options

| Option              |                                                                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsconfigRootDir`   | Required: where the type-aware rules find the tsconfig (`import.meta.dirname`).                                                                                                          |
| `files`             | The files the TypeScript rules apply to; every file linted when left out.                                                                                                                |
| `ignores`           | Files nothing lints (generated code, coverage).                                                                                                                                          |
| `extends`           | Configs the TypeScript files extend after the kit's base and before Prettier's (`angular.configs.tsRecommended`, eslint-comments' `recommended`).                                        |
| `processor`         | A processor for the TypeScript files (`angular.processInlineTemplates`).                                                                                                                 |
| `rules`             | The app's rules for the TypeScript files, over the kit's.                                                                                                                                |
| `restrictedImports` | `{ paths, patterns }` the files can't import besides relative ones, in `no-restricted-imports`' format.                                                                                  |
| `noTypeAssertions`  | No `as` (`as const` still allowed): `consistent-type-assertions` with `assertionStyle: "never"`.                                                                                         |
| `untypedFiles`      | Files linted without type information (`tseslint.configs.disableTypeChecked`).                                                                                                           |
| `specFiles`         | Specs and test helpers, where the `no-unsafe-*` rules are off: Vitest's asymmetric matchers and the calls spies record are `any`.                                                        |
| `naming`            | `{ roots, extensions = ["ts"], ignores }`: each root's files and folders in camelCase, middle extensions (`.command`, `.unit-spec`) ignored; `ignores` keeps other names (locale files). |

`noRestrictedImports({ paths, patterns })` gives the rule's entry with relative imports included, for a config object that lets some files import what the rest can't (a rule set again replaces it whole). `relativeImports` is the pattern alone.

Path aliases need no option: the rule bans relative paths whatever the aliases are. What stays in each app's config: its framework's bans (Nest's modules outside their wrappers, Nest's route decorators, `HttpClient` outside the API service) as `restrictedImports`, and the rules only one app relaxes (angular-eslint's selectors, the frontend allowing `!`, the backend's `no-unused-vars` with `_` names).

## Oxlint

Type-aware ESLint builds a TypeScript program in Node's heap: an app of a thousand files needs several gigabytes and a minute and a half. `@elvis8899/kit-eslint-config/oxlint` gives the same rules to Oxlint, type-aware through oxlint-tsgolint (TypeScript 7, in Go, outside Node's heap), in about ten seconds. It imports neither ESLint nor typescript-eslint, so an app linting with Oxlint alone needs no TypeScript 6.

```bash
yarn add -D @elvis8899/kit-eslint-config oxlint oxlint-tsgolint eslint-plugin-check-file
```

```ts
// oxlint.config.mts
import { kitOxlintConfig } from "@elvis8899/kit-eslint-config/oxlint";

export default kitOxlintConfig({
  ignores: ["prisma/generated/**", "coverage/**"],
  noTypeAssertions: true,
  restrictedImports: { paths: [{ name: "nestjs-pino", message: "Log with the kit's Logger." }] },
  naming: { roots: ["src", "test"] },
  rules: { "typescript/no-extraneous-class": "off" },
  overrides: [{ files: ["scripts/**/*.ts"], rules: { "no-console": "off" } }],
});
```

Then `oxlint src test`.

- `kitOxlintConfig(options)` starts from `oxlintBase`: `kitConfig`'s rules in Oxlint's names (`typescript/…` for typescript-eslint's), generated from it by `yarn oxlint:base` (a spec fails when they drift apart). The options are `kitConfig`'s, but for `tsconfigRootDir`, `files`, `extends`, `processor` and `untypedFiles`; `rules` take Oxlint's names, and `jsPlugins` and `overrides` are Oxlint's (an Angular app passes `"@angular-eslint/eslint-plugin"` and angular-eslint's `tsRecommended` rules).
- The bans `no-restricted-syntax` gave: labels (`no-labels`), `with` (`no-with`, in the base), setters (`kit/no-setters`, from the kit's own JS plugin, `@elvis8899/kit-eslint-config/oxlintPlugin`). `no-octal` has no equivalent: TypeScript rejects octal literals itself.
- Disable directives: an unused one is an error, and so is a bare `eslint-disable` naming no rule (`unicorn/no-abusive-eslint-disable`). Nothing requires a reason after `--`, as eslint-comments' `require-description` did; `typescript/ban-ts-comment` (in the base) still asks one of `@ts-expect-error`.
- `oxlintRestrictedImports({ paths, patterns })` gives the rule's entry with relative imports included, for an override.
- Oxlint's `no-restricted-imports` also checks dynamic `import()`s, which ESLint's doesn't: lazy routes import by alias too.
- Prettier isn't a lint rule here: format with Prettier itself (a pre-commit hook).
- Oxlint parses no Angular templates: an Angular app keeps ESLint for angular-eslint's template rules alone (no type information, no `kitConfig`).

## Development

`yarn build` (TypeScript 6, to `dist/`), `yarn typecheck` (TypeScript 7), `yarn test`: the specs lint the fixtures in `test/fixtures/` with both factories' configs, ESLint's and Oxlint's, and check that `oxlintBase` is `kitConfig`'s rules (`yarn oxlint:base` writes it again), 100% coverage.
