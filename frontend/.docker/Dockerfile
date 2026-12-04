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

FROM node:26-slim AS builder
# Node 26's images come without Yarn (or Corepack): install the root
# package.json's packageManager version
RUN npm install -g yarn@1.22.22
WORKDIR /app
# The workspace's manifests with only the web app and the contracts in it
COPY package.json yarn.lock .docker/pruneWorkspace.js ./
COPY frontend/package.json frontend/
COPY packages/kitRoutes/package.json packages/kitRoutes/
COPY packages/kitEslintConfig/package.json packages/kitEslintConfig/
COPY packages/kitAngular/package.json packages/kitAngular/
COPY packages/kitAngularTesting/package.json packages/kitAngularTesting/
COPY packages/contracts/package.json packages/contracts/
# --ignore-scripts skips the root's postinstall, which builds the contracts
# before their sources are copied. A slow registry can wait past yarn's 30 s timeout: allow 10 minutes
RUN node pruneWorkspace.js frontend \
  && yarn install --frozen-lockfile --ignore-scripts --network-timeout 600000
COPY packages/kitRoutes packages/kitRoutes
COPY packages/kitAngular packages/kitAngular
COPY packages/contracts packages/contracts
COPY frontend frontend
RUN yarn workspace @elvis8899/kit-routes build \
  && yarn workspace @elvis8899/kit-angular build \
  && yarn workspace @library/contracts build
WORKDIR /app/frontend
# No type or template checks: they're CI's, which deploys only its own image
RUN yarn build:unchecked

# CI's: the context is a build made beforehand (frontend/dist/frontend/browser)
FROM web AS prebuilt
COPY . /usr/share/nginx/html

# The default: built from the sources above
FROM web
COPY --from=builder /app/frontend/dist/frontend/browser /usr/share/nginx/html
