# Production image for the API. Build context: the repository root.
# Targets: `migrate` applies migrations and exits; the default (last) stage runs the API.
# Bun runs the TypeScript itself (src/main.ts): there's no compiled API, only
# the kit's and the contracts' builds, which the apps import.

# Shared base: Prisma's schema engine (migrations) needs OpenSSL. The Bun
# version is the root package.json's packageManager's
FROM oven/bun:1.4.5-debian AS base
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl dumb-init \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Every workspace's manifest: bun.lock is the whole workspace's, and
# `bun install --filter` installs only what the API and the packages it
# builds need from it (no pruneWorkspace.js, which a frozen bun.lock refuses)
FROM base AS manifests
COPY package.json bun.lock bunfig.toml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/kitRoutes/package.json packages/kitRoutes/
COPY packages/kitServer/package.json packages/kitServer/
COPY packages/kitEslintConfig/package.json packages/kitEslintConfig/
COPY packages/kitAngular/package.json packages/kitAngular/
COPY packages/kitAngularTesting/package.json packages/kitAngularTesting/
COPY packages/contracts/package.json packages/contracts/

# Build the kit and the contracts and generate the Prisma client into
# prisma/generated. No type check: CI's typecheck has run before any deploy.
# --ignore-scripts skips the root's postinstall, which builds the whole kit
# before its sources are copied
FROM manifests AS builder
RUN bun install --frozen-lockfile --ignore-scripts --filter backend \
  --filter ./packages/kitRoutes --filter ./packages/kitServer \
  --filter ./packages/contracts
COPY packages/kitRoutes packages/kitRoutes
COPY packages/kitServer packages/kitServer
COPY packages/contracts packages/contracts
COPY backend backend
RUN bun run --cwd packages/kitRoutes build \
  && bun run --cwd packages/kitServer build \
  && bun run --cwd packages/contracts build
WORKDIR /app/backend
RUN bun run generate

# One-shot migration runner (docker-compose service `migrate-deploy`)
FROM builder AS migrate
ENTRYPOINT ["bun", "run", "migrate:deploy"]

# Runtime dependencies only, plus the Prisma CLI
FROM manifests AS prod-deps
RUN bun install --frozen-lockfile --ignore-scripts --production --filter backend
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma

FROM base AS runtime
ARG VERSION=1.0.0
ENV NODE_ENV=production \
    TZ=America/Sao_Paulo \
    VERSION=${VERSION}
# The manifests and node_modules (node_modules/@library/contracts links to
# packages/contracts, the @elvis8899/kit-* packages to packages/kit*), what
# was built, then the API's sources with tsconfig.json (its path aliases and
# useDefineForClassFields, which Bun reads) and bunfig.toml (no .env loading)
COPY --chown=bun:bun --from=prod-deps /app ./
COPY --chown=bun:bun --from=builder /app/packages/kitRoutes/dist ./packages/kitRoutes/dist
COPY --chown=bun:bun --from=builder /app/packages/kitServer/dist ./packages/kitServer/dist
COPY --chown=bun:bun --from=builder /app/packages/contracts/dist ./packages/contracts/dist
COPY --chown=bun:bun --from=builder /app/backend/prisma ./backend/prisma
COPY --chown=bun:bun backend/src ./backend/src
COPY --chown=bun:bun backend/tsconfig.json backend/bunfig.toml backend/prisma.config.ts ./backend/
WORKDIR /app/backend
# No .env in the image: Compose passes the settings in when the container
# starts (env_file in .docker/docker-compose.yml), so the secrets stay out of
# the image and any registry it's pushed to
USER bun
EXPOSE 3000
ENTRYPOINT ["dumb-init", "--"]
CMD ["bun", "src/main.ts"]
