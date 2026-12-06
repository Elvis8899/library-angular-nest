# Library Backend

REST API for the [Library](../README.md) project: [`@elvis8899/kit-server`](../packages/kitServer/README.md) on Fastify (the contracts' route tables served by use cases), Prisma + PostgreSQL, Zod validation and fp-ts pipelines. API documentation is served by Swagger at `/swagger/` (the document at `/swagger/json`).

See the [root README](../README.md) for setup, demo accounts and the Docker dev stack.

## Scripts

| Command                                              | Description                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| `bun run start:dev`                                  | Watch mode on port 3000                                                         |
| `bun run build`                                      | Type-check only: Bun runs `src/main.ts` itself, with no compiled output         |
| `bun run scaffold <module> <useCase> command\|query` | A use case's files: the use case, its binding, its contract and route, its spec |
| `bun run lint`                                       | Oxlint, type-aware (the kit's server preset, `oxlint.config.mts`), fixing       |
| `bun run migrate`                                    | Create and apply a migration (`prisma migrate dev`)                             |
| `npx prisma db seed`                                 | Seed demo users and books                                                       |
| `make dockerDev`                                     | Start the full dev stack with Docker Compose (run it from the repo root)        |

## Configuration

The app reads `.env` (`.env.dev` in the Docker dev stack, `.env.test` for tests). See `.env.example` for all variables.

`JWT_SECRET_KEY` and `JWT_REFRESH_SECRET` are required and must be at least 32 characters long. The app refuses to start without them.

## Tests

Tests run against a real PostgreSQL database (`library-test`):

```bash
docker compose -f ../.docker/docker-compose-dev.yml up postgres -d
bun run test:migrate
```

| Command             | Runs                                                                     |
| ------------------- | ------------------------------------------------------------------------ |
| `bun run test:unit` | `*.unit-spec.ts`: command and query handlers with in-memory repositories |
| `bun run test:inte` | `*.inte-spec.ts`: Prisma repositories against PostgreSQL                 |
| `bun run test:e2e`  | `*.e2e-spec.ts`: the whole app (`createApp`) over HTTP with supertest    |
| `bun run test:cov`  | All of the above. Fails below 100% coverage. This is what CI runs.       |

The tests run on [Vitest](https://vitest.dev) (`vitest.config.mts`), run on Bun (`bun --bun vitest`), which strips their types without checking them; `bun run typecheck` does, and CI runs it.

The suites run in parallel, on half the CPUs. Before the integration and e2e suites start, `test/globalSetup.ts` copies `library-test` to one database per Vitest worker (`library-test-1`, `library-test-2`…), so `library-test` itself must be migrated and have no other connections. The copies are made again on every run.

To run a single file or test, call Vitest without `--coverage`. The scripts check coverage thresholds, which fail on partial runs:

```bash
bun --env-file=.env.test --bun vitest run test/modules/user/document.unit-spec.ts
bun --env-file=.env.test --bun vitest run -t "test name" <file>
bun run test:watch               # reruns the suites a change affects
```

## Code organisation

Each feature in `src/modules/` (the core `auth`, `user`, `audit` and `liveUpdates`, and the lending example `book` and `rental`) is one module (`<module>.module.ts`, `defineModule`) split into `commands/` (writes), `queries/` (reads), `domain/` (Zod entities, errors, events), `database/` (repository port with Prisma and in-memory implementations) and its route bindings (`<module>.bindings.ts`); what the API sends and receives, its routes included, is in `packages/contracts`. `src/app.setup.ts` builds the app (`createApp`, over the kit's `serveApi`), which `main.ts` and the e2e specs run. Imports use path aliases (`@modules/user/`, `@shared/`, …); relative imports are rejected by lint. See [`CLAUDE.md`](../CLAUDE.md) for details.
