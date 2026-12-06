# Packages

- `contracts/`: `@library/contracts`, this app's contracts (private, never published).
- `kit*/`: the `@elvis8899/kit-*` packages, the toolkit the apps built from this seed share instead of copying code by hand. Public, on [npmjs.com](https://www.npmjs.com/), under the `@elvis8899` scope, all at one version number.

| Package                                                         | Folder               |                                                                                                                                                                    |
| --------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`@elvis8899/kit-routes`](kitRoutes/README.md)                  | `kitRoutes/`         | An API's routes declared once with Zod, the named contracts' registry and OpenAPI pieces, the wire's helpers, the error body                                       |
| [`@elvis8899/kit-server`](kitServer/README.md)                  | `kitServer/`         | The API server on Fastify: route tables served by use cases, a container, run hooks, domain events and errors, OpenAPI, repository ports, sessions, Prisma helpers |
| [`@elvis8899/kit-eslint-config`](kitEslintConfig/README.md)     | `kitEslintConfig/`   | The lint presets the apps share: Oxlint's for a kit-server and a kit-angular app, ESLint's for Angular templates                                                   |
| [`@elvis8899/kit-angular`](kitAngular/README.md)                | `kitAngular/`        | The Angular client: `ApiService` typed by the app's routes, its interceptors, the screens' small building blocks                                                   |
| [`@elvis8899/kit-angular-testing`](kitAngularTesting/README.md) | `kitAngularTesting/` | Angular specs on Vitest: Spectator's API on TestBed, DOM matchers, `apiTesting()` standing in for `ApiService`                                                     |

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

A push to main releases the changesets it carries, in the repository's one workflow, CI (`.github/workflows/kit.yml`), which also checks the kit on every pull request and push, in its `backend` job (`bun run kit:format:check`, `bun run kit:typecheck`, `bun run kit:test`, beside the apps' suites):

1. Its `version` job applies the pending changesets (`bun run kit:version`: the new version in each `package.json`, the changelogs, `bun.lock`, the changesets deleted) without committing, and hands the change to the other jobs as a patch.
2. The `backend` and `frontend` jobs check that versioned tree. If any fails, nothing is committed or published, and the changesets stay pending for the next push.
3. Once both pass, the `release` job commits the change to main as "Version the kit" and pushes it (refused when main has moved on since the run's commit: the newer push's run releases instead, so npm never gets a version main doesn't record), then publishes each kit package whose version npm doesn't have (`bun run kit:release`: the build, then `changeset publish`), with a provenance statement, a tag (`@elvis8899/kit-routes@0.1.0`…) and a GitHub release.

So after a push with changesets, main has one more commit than yours: pull before the next push. That commit is pushed with the workflow's own token, which starts no run; its content is what the run checked. A push without changesets publishes only what npm lacks, usually nothing, so a release whose publish failed goes out with the next push, or from Actions → CI → Run workflow, on main. Versioning by hand still works: `bun run kit:version` locally, commit, push, and the run publishes.

npm authenticates the job by trusted publishing: no token or secret, npm trusts this repository's `kit.yml` for each package whose settings name it; that's why the whole CI is in a file of that name, and renaming it means changing each package's trusted publisher first. npm only lets a package that exists name a trusted publisher, so **a new package's first version is published by hand**, then given its trusted publisher.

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

To try a publish without the CI: `npm login`, then `npm publish --dry-run` in a package's folder lists what would go up (`dist/`, `src/` without specs, the README, the changelog, `package.json`); kit-angular publishes its `dist/` folder, the Angular Package Format ng-packagr writes (`publishConfig.directory`), so its dry run is `npm publish --dry-run` in `packages/kitAngular/dist` after `bun run build`; kit-angular-testing's the same, in `packages/kitAngularTesting/dist`.

### Using it in another app

Public packages install without a token: `bun add @elvis8899/kit-routes` (and `zod`), `bun add @elvis8899/kit-server` with its peers (its README), `bun add -D @elvis8899/kit-eslint-config` with its peers, `bun add @elvis8899/kit-angular` in an Angular app (its README: the routes it registers, the interceptors' options), and `bun add -D @elvis8899/kit-angular-testing` for its specs (its README: the setup file, the matchers). The apps' CI and Docker builds need nothing new.
