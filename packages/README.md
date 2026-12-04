# Packages

- `contracts/`: `@library/contracts`, this app's contracts (private, never published).
- `kit*/`: the `@elvis8899/kit-*` packages, the toolkit the apps built from this seed share instead of copying code by hand. Public, on [npmjs.com](https://www.npmjs.com/), under the `@elvis8899` scope, all at one version number.

| Package                                                         | Folder               |                                                                                                                              |
| --------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [`@elvis8899/kit-routes`](kitRoutes/README.md)                  | `kitRoutes/`         | An API's routes declared once with Zod, the named contracts' registry and OpenAPI pieces, the wire's helpers, the error body |
| [`@elvis8899/kit-server`](kitServer/README.md)                  | `kitServer/`         | The API server on Fastify: route tables served by use cases, a container, run hooks, domain events and errors, OpenAPI       |
| [`@elvis8899/kit-eslint-config`](kitEslintConfig/README.md)     | `kitEslintConfig/`   | The flat ESLint config the apps share                                                                                        |
| [`@elvis8899/kit-angular`](kitAngular/README.md)                | `kitAngular/`        | The Angular client: `ApiService` typed by the app's routes, its interceptors, the screens' small building blocks             |
| [`@elvis8899/kit-angular-testing`](kitAngularTesting/README.md) | `kitAngularTesting/` | Angular specs on Vitest: Spectator's API on TestBed, DOM matchers, `apiTesting()` standing in for `ApiService`               |

The seed's own apps use the kit through the workspace (`bun install` links and builds it), so a change to the kit reaches them at once; the other apps install the published versions.

## Working on the kit

```bash
bun run kit:build        # each package's dist/ (TypeScript 6; kit-angular and kit-angular-testing with ng-packagr)
bun run kit:typecheck    # TypeScript 7, the specs included (the Angular packages: 6, as Angular)
bun run kit:test         # each package's specs, 100% coverage
bun run changeset        # describe a change for the next release
```

Every change that should reach the apps goes with a changeset (`bun run changeset`: the packages it touches, patch, minor or major, and a line for the changelog), committed with it. The packages are one "fixed" group (`.changeset/config.json`): a release bumps them all to the same version, whichever changed. Below 1.0.0, a breaking change is a minor.

## Releasing

Node.js CI (`.github/workflows/node.js.yml`) checks the kit on every pull request and push, in its `build` job: `bun run kit:format:check`, `bun run kit:typecheck` and `bun run kit:test`, beside the apps' suites. `.github/workflows/kit.yml` only releases: its `release` job starts when a Node.js CI run of a push to main passes (`workflow_run`), checks out that commit (main's head; when main has moved on since, it skips, and the newer commit's run releases), and with Changesets' action does one of two things:

- with changesets pending, it opens or updates a pull request, "Version the kit", that applies them: the new version in each `package.json`, the changelogs, the changesets deleted. Merging it is the release.
- with none pending, it publishes to npm each kit package whose version isn't there yet (`bun run kit:release`: the build, then `changeset publish`), with a provenance statement, and tags the commit (`@elvis8899/kit-routes@0.1.0`…).

Without the pull request: `bun run kit:version` locally, commit, push to main; the push publishes once its Node.js CI run passes. A failed run releases nothing: the next passing one does, or Actions → Kit → Run workflow, on main.

The "Version the kit" pull request is pushed with the workflow's own token, which starts no workflow, so no checks run on it; merging it is a push to main like any other, whose Node.js CI run then starts the publish.

npm authenticates the job by trusted publishing: no token or secret, npm trusts this repository's `kit.yml` for each package whose settings name it. npm only lets a package that exists name a trusted publisher, so **a new package's first version is published by hand**, then given its trusted publisher.

### A new package's first publish

1. **npm account.** `elvis8899` on npmjs.com, with two-factor authentication (a passkey works); the scope `@elvis8899` is the username.
2. **Publish it by hand**, from a terminal on the host (not the distrobox), in the repository's folder (kit-angular's folder is `packages/kitAngular/dist` and kit-angular-testing's `packages/kitAngularTesting/dist`, after `bun run kit:build`); the command prints npm URLs to open (the login, then each publish's one-time password), and the login stays in the throwaway container:

   ```sh
   podman run --rm -i --userns=keep-id --user 1000:1000 --network host \
     -v "$PWD":/usr/src/app -w /usr/src/app --entrypoint "" \
     localhost/grupo-terra-dev_app:latest sh -c '
       export HOME=/tmp
       npm login --auth-type=web &&
       cd packages/<package folder> && npm publish --access public'
   ```

3. **Its trusted publisher.** On npmjs.com, the package → Settings → Trusted Publisher → GitHub Actions: owner `Elvis8899`, repository `library-angular-nest`, workflow `kit.yml`, no environment. From then on the `release` job publishes its versions.
4. **Pull requests from Actions** (once). Settings → Actions → General → Workflow permissions: allow GitHub Actions to create and approve pull requests, so the job can open "Version the kit".

To try a publish without the CI: `npm login`, then `npm publish --dry-run` in a package's folder lists what would go up (`dist/`, `src/` without specs, the README, the changelog, `package.json`); kit-angular publishes its `dist/` folder, the Angular Package Format ng-packagr writes (`publishConfig.directory`), so its dry run is `npm publish --dry-run` in `packages/kitAngular/dist` after `bun run build`; kit-angular-testing's the same, in `packages/kitAngularTesting/dist`.

### Using it in another app

Public packages install without a token: `bun add @elvis8899/kit-routes` (and `zod`), `bun add @elvis8899/kit-server` with its peers (its README), `bun add -D @elvis8899/kit-eslint-config` with its peers, `bun add @elvis8899/kit-angular` in an Angular app (its README: the routes it registers, the interceptors' options), and `bun add -D @elvis8899/kit-angular-testing` for its specs (its README: the setup file, the matchers). The apps' CI and Docker builds need nothing new.
