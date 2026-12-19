#!/bin/sh
# Runs a command in a folder of the repository, for the Git hooks and
# testSuites.sh: scripts/withBun.sh <folder> <command…>. Where the shell has
# no Bun (a distrobox, an immutable desktop), in a throwaway rootless Podman
# container with this repository's Bun and Node, and Git and OpenSSL, on the
# host's network for Postgres and the storage. Its image is built the first
# time, and again when either version changes; HOOK_IMAGE names another that
# has all four. With neither Bun nor Podman it says so and fails.
dir=${1:?usage: withBun.sh <folder> <command…>}
shift
# Podman runs on the host, where a distrobox's /run/host/... doesn't exist
repo=$(cd "$(dirname "$0")/.." && pwd)
repo=${repo#/run/host}

if command -v bun >/dev/null 2>&1; then
  cd "$repo/$dir" && exec "$@"
fi
if ! command -v podman >/dev/null 2>&1; then
  echo "hooks: this shell has neither Bun nor Podman, so they can't run here: install Bun and Node (README, \"Requirements\") and try again." >&2
  exit 1
fi

bun=$(sed -n 's/.*"packageManager": *"bun@\([^"]*\)".*/\1/p' "$repo/package.json")
node=$(cat "$repo/.nvmrc")
image=${HOOK_IMAGE:-localhost/library-hooks:bun-$bun-node-$node}
if ! podman image exists "$image"; then
  if [ -n "$HOOK_IMAGE" ]; then
    echo "hooks: no Bun in this shell, and no image $image (HOOK_IMAGE) to run them in." >&2
    exit 1
  fi
  echo "hooks: no Bun in this shell: building $image to run them in, this once…" >&2
  log=$(mktemp)
  podman build --tag "$image" - >"$log" 2>&1 <<EOF || {
FROM docker.io/oven/bun:$bun-debian AS bun
FROM docker.io/library/node:$node-slim
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx && apt-get update -y \\
  && apt-get install -y --no-install-recommends git openssl \\
  && rm -rf /var/lib/apt/lists/*
EOF
    tail -n 20 "$log" >&2
    rm -f "$log"
    echo "hooks: they can't run here: the image didn't build (above)." >&2
    exit 1
  }
  rm -f "$log"
fi

# At its own path, which Git may name in GIT_INDEX_FILE (git commit <file>)
exec podman run --rm --userns=keep-id --user "$(id -u):$(id -g)" \
  --network host --security-opt label=disable -e HOME=/tmp \
  ${GIT_INDEX_FILE:+-e GIT_INDEX_FILE} \
  ${VITEST_MAX_WORKERS:+-e VITEST_MAX_WORKERS} \
  -v "$repo":"$repo" -w "$repo/$dir" --entrypoint "" "$image" "$@"
