# @elvis8899/kit-eslint-config

The lint config the kit's apps share, and `kit-updates`, the command that tells what has a newer version ([Updates](#updates)). An app lints with Oxlint, type-aware, from a preset for what it is: `kitOxlintConfig({ preset: "server" })` for an API on `@elvis8899/kit-server`, `{ preset: "angular" }` for an Angular app on `@elvis8899/kit-angular`, which keeps ESLint only for its templates (`kitAngularTemplates()`). Both start from typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked` with the relaxations the apps agree on, no relative imports (path aliases instead), and camelCase file and folder names with a role suffix (`createUser.command.ts`). `kitConfig`, the flat ESLint config the Oxlint rules are generated from, is still exported for an app that lints with ESLint.

```bash
bun add -D @elvis8899/kit-eslint-config oxlint oxlint-tsgolint eslint-plugin-check-file
# an Angular app's templates
bun add -D eslint typescript-eslint angular-eslint
```

Part of the `@elvis8899/kit-*` packages, which share one version number (see [`packages/README.md`](../README.md)).

## Presets

```ts
// backend/oxlint.config.mts
import { kitOxlintConfig } from "@elvis8899/kit-eslint-config/oxlint";

export default kitOxlintConfig({
  preset: "server",
  ignores: ["prisma/generated/**", "coverage/**", "**/*.{js,mjs}"],
  naming: { roots: ["src", "test", "prisma", "scripts"] },
  overrides: [{ files: ["prisma/seed.ts", "scripts/**/*.ts"], rules: { "no-console": "off" } }],
});
```

```ts
// frontend/oxlint.config.mts
import { kitOxlintConfig } from "@elvis8899/kit-eslint-config/oxlint";

export default kitOxlintConfig({
  preset: "angular",
  specFiles: ["src/app/shared/utils/test/**/*.ts"],
  naming: { roots: ["src"], ignores: ["src/app/shared/i18n/translations/*-*.ts"] },
});

// frontend/eslint.config.mts: the templates, which Oxlint can't parse
import { kitAngularTemplates } from "@elvis8899/kit-eslint-config/angularTemplates";

export default kitAngularTemplates();
```

Then `oxlint src test` (and `eslint "src/**/*.{html,ts}"` for the templates).

### Fixing

`oxlint --fix src test && oxlint src test`: the second run tells what the first leaves to a person, the unused disable directives and `no-unnecessary-boolean-literal-compare`. That rule's fix turns `done === false` into `!done`, not the same where the value is missing in spite of its type, and Oxlint can't keep a rule without its fix, so `kitOxlintConfig` leaves the rule out when the command has `--fix`. A pre-commit hook that fixes the staged files runs both on them too, or the two first show up in CI.

- **`"server"`**: no Nest (`@nestjs/*`, `nestjs-pino`, `reflect-metadata`: the kit's container, routes and `Logger` replace them); no `as` (`noTypeAssertions`: casts go through `FPF.unsafeCoerce`); `no-unsafe-member-access` allowing optional chaining; `no-unused-vars` ignoring `_` names; `no-extraneous-class` and `no-unsafe-class-instance-assignment` off (fakes stand in for ports as plain values of their shape).
- **`"angular"`**: angular-eslint's recommended TypeScript rules (its `@angular-eslint/eslint-plugin` as a JS plugin, `angular-eslint` installed); `HttpClient` only through `ApiService`; `**/*.spec.ts` as spec files; names checked in `.ts` and `.html` files; Angular's idioms the strict rules refuse (`ignoreArrowShorthand` for void callbacks, `!` allowed, decorated empty classes, `void` types, unbound methods, options classes as literals, `obj["private"]` in specs, numbers in templates' strings); the selectors prefixed `app` (an attribute's camelCase, an element's kebab-case).
- The options add to a preset's bans (`restrictedImports`), spec files and plugins, and win over its rules (`rules`, `noTypeAssertions`): a rule the app sets again is the app's. An override that sets `no-restricted-imports` replaces it whole for its files: `oxlintRestrictedImports(…)` gives it with relative imports banned.
- `kitAngularTemplates()` (`@elvis8899/kit-eslint-config/angularTemplates`): angular-eslint's `templateRecommended` and `templateAccessibility` on the `.html` files and, through its processor, the inline templates; no type information, and unused disable directives left to Oxlint, which knows every rule.

## ESLint: `kitConfig`

The same rules as a flat ESLint config, which `oxlintBase` is generated from. An app that lints with ESLint needs its peers:

```bash
bun add -D @elvis8899/kit-eslint-config eslint @eslint/js typescript-eslint eslint-plugin-check-file eslint-plugin-prettier eslint-config-prettier prettier
```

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
      paths: [{ name: "pg", message: "Query through the repositories (@db/client)." }],
    },
    untypedFiles: ["**/*.{js,mjs,d.ts}"],
    naming: { roots: ["src", "test", "scripts"] },
    rules: { "@typescript-eslint/no-extraneous-class": "off" },
  }),
  {
    // The one file that wraps pg: relative imports stay banned
    files: ["src/db/client.ts"],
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

### What every app gets

- `eslint.configs.recommended`, `tseslint.configs.strictTypeChecked` and `stylisticTypeChecked`, with `projectService` from `tsconfigRootDir`; then the app's `extends`; then `eslint-plugin-prettier/recommended` (which includes `eslint-config-prettier`).
- `no-console`: an error (an app turns it off for its scripts).
- `@typescript-eslint/prefer-nullish-coalescing` ignores strings: `text.trim() || null`, an empty text meaning none.
- `@typescript-eslint/prefer-optional-chain` off: its rewrite of `x === null || x.y === null` (`x?.y === null`) is false for a null `x`.
- `no-restricted-syntax`: no labels, no `with`, no property setters.
- `no-restricted-imports`: no relative imports (`./`, `../`, as the pattern `regex: "^\\.{1,2}/"`, which Oxlint reads too), plus the app's `restrictedImports` (`paths`, and `patterns` by `group` or `regex`).

### Options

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

Path aliases need no option: the rule bans relative paths whatever the aliases are. What stays in each app's config: its own bans (a client only one file may use) as `restrictedImports`, and the rules only one app relaxes (angular-eslint's selectors, the frontend allowing `!`, the backend's `no-unused-vars` with `_` names).

## Why Oxlint, and what it does differently

Type-aware ESLint builds a TypeScript program in Node's heap: an app of a thousand files needs several gigabytes and a minute and a half. `@elvis8899/kit-eslint-config/oxlint` gives the same rules to Oxlint, type-aware through oxlint-tsgolint (TypeScript 7, in Go, outside Node's heap), in about ten seconds. It imports neither ESLint nor typescript-eslint, so an app linting with Oxlint alone needs no TypeScript 6.

- `kitOxlintConfig(options)` starts from `oxlintBase`: `kitConfig`'s rules in Oxlint's names (`typescript/…` for typescript-eslint's), generated from it by `bun run oxlint:base` (a spec fails when they drift apart). The options are `kitConfig`'s, but for `tsconfigRootDir`, `files`, `extends`, `processor` and `untypedFiles`; `rules` take Oxlint's names, and `jsPlugins` and `overrides` are Oxlint's (the presets bring an Angular app's).
- The bans `no-restricted-syntax` gave: labels (`no-labels`), `with` (`no-with`, in the base), setters (`kit/no-setters`, from the kit's own JS plugin, `@elvis8899/kit-eslint-config/oxlintPlugin`). `no-octal` has no equivalent: TypeScript rejects octal literals itself.
- Disable directives: an unused one is an error, (in a run without `--fix`), and so is a bare `eslint-disable` naming no rule (`unicorn/no-abusive-eslint-disable`). Each says why after `--` (`// eslint-disable-next-line no-console -- the command's output`), as eslint-comments' `require-description` asked: `kit/require-description`, from the kit's plugin; `typescript/ban-ts-comment` (in the base) asks the same of `@ts-expect-error`.
- `oxlintRestrictedImports({ paths, patterns })` gives the rule's entry with relative imports included, for an override.
- Oxlint's `no-restricted-imports` also checks dynamic `import()`s, which ESLint's doesn't: lazy routes import by alias too.
- Prettier isn't a lint rule here: format with Prettier itself (a pre-commit hook).
- Oxlint parses no Angular templates: an Angular app keeps ESLint for angular-eslint's template rules alone (`kitAngularTemplates()`: no type information, no `kitConfig`).

## Updates

`kit-updates` tells what Dependabot would, without waiting for it: the npm packages and Docker images with a newer version, and the known security problems. It's a script of the app's root `package.json`, run on Bun from there:

```json
"updates": "kit-updates"
```

```
$ bun run updates
npm packages (1)
  env-var  7.5.0 → 8.0.0  backend

Docker images (2)
  certbot/certbot  v5.12.0 → v5.12.1  .docker/docker-compose.yml
  dpage/pgadmin4   9.19.0 → 9.20.0    .docker/docker-compose-dev.yml, .docker/docker-compose.yml

Security problems (1)
  effect 3.20.0  high: Effect: ReDoS in Schema.TemplateLiteral compiled regex
    through prisma; https://github.com/advisories/GHSA-7589-6fvf-x4pw

What .github/dependabot.yml ignores isn't listed.
```

- **npm packages**: what the workspaces' `package.json`s and the root's overrides ask for, at the version `bun.lock` installs, against npm's latest release (no prereleases, and no deprecated version when the latest is held back).
- **Docker images**: those the compose files, Dockerfiles, workflows and shell scripts name (`image:`, `FROM`, `docker run` or `podman run` lines, an `image=` variable), asked of their registries without a login. Only tags of the same shape count: the same prefix, number of parts and suffix, so `26-slim` is compared with `27-slim` alone. An image named at two versions is pointed out; variables, `localhost/` images and tags that aren't versions (`latest`) are skipped.
- **Security problems**: npm's advisories for everything installed, as `bun audit` gives, with the dependencies that bring each package.
- **What's held back on purpose** is `.github/dependabot.yml`'s `ignore`s, so there's one list to keep: `dependency-name` with its wildcards, `update-types` and `versions`, the `bun` and `npm` entries' for packages and the `docker` and `docker-compose` ones' for images, whichever their folders. `postgres`, `library/postgres` and `docker.io/library/postgres` are one image.
- It exits with 0 whatever it finds, and with 1 when a check couldn't be made (a registry didn't answer), saying which.

`--reminder` is for a pre-push hook: at most once a week it prints one line when there's something, `5 updates available, 1 security problem: bun run updates`. It always exits with 0, takes 8 seconds at most, and says nothing when it can't check (no internet), which it tries again on the next push. When it last checked is in the root's `node_modules/.cache/kit-updates/`. In `.husky/pre-push`, away from the hook's stdin, where Git lists what's pushed:

```sh
bun run --silent updates --reminder </dev/null || true
```

It lives in this package because it's the development tooling every app already has, in `devDependencies` alone: nothing of it reaches an app's server or bundle. It brings no dependency.

## Development

`bun run build` (TypeScript 6, to `dist/`), `bun run typecheck` (TypeScript 7), `bun run test`: the specs lint the fixtures in `test/fixtures/` with both factories' configs, ESLint's and Oxlint's (the presets included), the templates in `test/templates/` with `kitAngularTemplates()`, and check that `oxlintBase` is `kitConfig`'s rules (`bun run oxlint:base` writes it again), 100% coverage. They run on Bun, whose YAML, JSONC and version ranges `src/updates/` reads with; its specs answer for the registries.
