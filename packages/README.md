# Packages

- `contracts/`: `@library/contracts`, this app's contracts (private, never published).
- `kit*/`: the `@elvis8899/kit-*` packages, the toolkit the apps built from this seed share instead of copying code by hand. Public, on [npmjs.com](https://www.npmjs.com/), under the `@elvis8899` scope, all at one version number.

| Package                                                     | Folder             |                                                                                                                              |
| ----------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| [`@elvis8899/kit-routes`](kitRoutes/README.md)              | `kitRoutes/`       | An API's routes declared once with Zod, the named contracts' registry and OpenAPI pieces, the wire's helpers, the error body |
| [`@elvis8899/kit-eslint-config`](kitEslintConfig/README.md) | `kitEslintConfig/` | The flat ESLint config the apps share                                                                                        |

The seed's own apps use the kit through the workspace (`yarn install` links and builds it), so a change to the kit reaches them at once; the other apps install the published versions.

## Working on the kit

```bash
yarn kit:build        # each package's dist/ (TypeScript 6)
yarn kit:typecheck    # TypeScript 7, the specs included
yarn kit:test         # each package's specs, 100% coverage
yarn changeset        # describe a change for the next release
```

Every change that should reach the apps goes with a changeset (`yarn changeset`: the packages it touches, patch, minor or major, and a line for the changelog), committed with it. The packages are one "fixed" group (`.changeset/config.json`): a release bumps them all to the same version, whichever changed. Below 1.0.0, a breaking change is a minor.

## Releasing

`.github/workflows/kit.yml` builds and tests the kit on every pull request and push that touches it. On main, its `release` job (Changesets' action) does one of two things:

- with changesets pending, it opens or updates a pull request, "Version the kit", that applies them: the new version in each `package.json`, the changelogs, the changesets deleted. Merging it is the release.
- with none pending, it publishes to npm each kit package whose version isn't there yet (`yarn kit:release`: the build, then `changeset publish`), with a provenance statement, and tags the commit (`@elvis8899/kit-routes@0.1.0`…).

Without the pull request: `yarn changeset version` locally, commit, push to main; the push publishes.

Version 0.1.0 is applied already (its changelogs are in each package): the first push to main with the token set publishes it.

### Before the first publish

1. **npm account and scope.** Sign up at npmjs.com as `elvis8899` (the user's own scope is the username) or, from another account, create the organization `elvis8899` (free for public packages). Turn on two-factor authentication.
2. **Token.** On npmjs.com, Access Tokens → Generate New Token → Granular Access Token: read and write on the `@elvis8899` scope (packages and scopes), no IP limits, an expiry you'll renew; for a first publish of a new package name, granular tokens need the scope permission, not per-package permissions. A classic "Automation" token works too, and skips two-factor prompts in CI.
3. **Secret.** In the GitHub repository: Settings → Secrets and variables → Actions → New repository secret, `NPM_TOKEN`, the token. The `release` job is skipped while it's unset.
4. **Pull requests from Actions.** Settings → Actions → General → Workflow permissions: allow GitHub Actions to create and approve pull requests, so the job can open "Version the kit".
5. **Push** to main. The `release` job publishes 0.1.0 of both packages; check them at `https://www.npmjs.com/package/@elvis8899/kit-routes`.

To try a publish without the CI: `npm login`, then `npm publish --dry-run` in a package's folder lists what would go up (`dist/`, `src/` without specs, the README, the changelog, `package.json`).

### Using it in another app

Public packages install without a token: `yarn add @elvis8899/kit-routes` (and `zod`), `yarn add -D @elvis8899/kit-eslint-config` with its peers. The apps' CI and Docker builds need nothing new.
