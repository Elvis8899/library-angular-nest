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
- `no-restricted-imports`: no relative imports (`./`, `../`), plus the app's `restrictedImports`.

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

## Development

`yarn build` (TypeScript 6, to `dist/`), `yarn typecheck` (TypeScript 7), `yarn test`: the spec lints the fixtures in `test/fixtures/` with the factory's config, 100% coverage.
