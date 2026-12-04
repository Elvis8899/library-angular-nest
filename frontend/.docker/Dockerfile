# Production image for the web app: nginx serving the Angular build, and
# proxying the API (its config is mounted from the root .docker/nginx.conf).
# Two ways to build it, the same image either way:
# - CI (the frontend-image job) copies the frontend job's checked build into
#   nginx, the build itself as the context, and pushes it to GHCR, which the
#   server only pulls:
#     docker build --target prebuilt -f frontend/.docker/Dockerfile frontend/dist/frontend/browser
# - by default, from the sources, the context being the repository root:
#     docker build -f frontend/.docker/Dockerfile .

FROM nginx:1.31.10 AS web

FROM oven/bun:1.4.5-debian AS bun

# Node runs the Angular CLI; Bun (the root package.json's packageManager
# version) installs the workspace and runs its scripts
FROM node:26-slim AS builder
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
# Every workspace's manifest: bun.lock is the whole workspace's, and
# `bun install --filter` installs only what the web app and the packages it
# builds need from it
COPY package.json bun.lock bunfig.toml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/kitRoutes/package.json packages/kitRoutes/
COPY packages/kitServer/package.json packages/kitServer/
COPY packages/kitEslintConfig/package.json packages/kitEslintConfig/
COPY packages/kitAngular/package.json packages/kitAngular/
COPY packages/kitAngularTesting/package.json packages/kitAngularTesting/
COPY packages/contracts/package.json packages/contracts/
# --ignore-scripts skips the root's postinstall, which builds the whole kit
# before its sources are copied
RUN bun install --frozen-lockfile --ignore-scripts --filter frontend \
  --filter ./packages/kitRoutes --filter ./packages/kitAngular \
  --filter ./packages/contracts
COPY packages/kitRoutes packages/kitRoutes
COPY packages/kitAngular packages/kitAngular
COPY packages/contracts packages/contracts
COPY frontend frontend
RUN bun run --cwd packages/kitRoutes build \
  && bun run --cwd packages/kitAngular build \
  && bun run --cwd packages/contracts build
WORKDIR /app/frontend
# No type or template checks: they're CI's, which deploys only its own image
RUN bun run build:unchecked

# CI's: the context is a build made beforehand (frontend/dist/frontend/browser)
FROM web AS prebuilt
COPY . /usr/share/nginx/html

# The default: built from the sources above
FROM web
COPY --from=builder /app/frontend/dist/frontend/browser /usr/share/nginx/html
