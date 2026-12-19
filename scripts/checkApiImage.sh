#!/bin/sh
# Starts the API's images as production does, on an empty Postgres and
# storage of their own: the migrations' (the Dockerfile's `migrate` stage)
# applies every one, as the compose file's migrate-deploy service, then the
# API's has a minute to answer /check/status. Fails with the API's log
# otherwise. CI builds both and runs it before a deploy, whose server builds
# them again. Nothing is published on the host, so it runs beside the dev
# stack: scripts/checkApiImage.sh <API's image> <migrations' image>, with
# DOCKER=podman where there's no Docker.
usage="usage: checkApiImage.sh <API's image> <migrations' image>"
image=${1:?$usage}
migrations=${2:?$usage}
docker=${DOCKER:-docker}
repo=$(cd "$(dirname "$0")/.." && pwd)
name=api-image-check-$$

cleanup() {
  for container in api storage db; do
    "$docker" rm -fv "$name-$container" >/dev/null 2>&1
  done
  "$docker" network rm "$name" >/dev/null 2>&1
}
trap cleanup EXIT
trap 'exit 1' INT TERM

fail() {
  echo "$1" >&2
  exit 1
}

# Tries a command once a second, for a minute
wait_for() {
  tries=60
  until "$@" >/dev/null 2>&1; do
    tries=$((tries - 1))
    [ "$tries" -gt 0 ] || return 1
    sleep 1
  done
}

# The compose file's services, at its versions: image_in <name>
image_in() {
  found=$(sed -n "s#^ *image:  *\($1:[^ ]*\).*#\1#p" "$repo/.docker/docker-compose.yml")
  [ -n "$found" ] || fail ".docker/docker-compose.yml names no $1 image"
  echo "$found"
}
postgres=$(image_in postgres) || exit 1
storage=$(image_in chrislusf/seaweedfs) || exit 1

"$docker" network create "$name" >/dev/null || exit 1
"$docker" run -d --name "$name-db" --network "$name" \
  --tmpfs /var/lib/postgresql \
  -e POSTGRES_USER=user -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=check "$postgres" >/dev/null || exit 1
"$docker" run -d --name "$name-storage" --network "$name" \
  -e AWS_ACCESS_KEY_ID=storage -e AWS_SECRET_ACCESS_KEY=storage-password \
  "$storage" mini -dir=/data >/dev/null || exit 1

# Runs an image with .env.test's settings, read by the shell, since
# --env-file would keep their quotes, but for where the two services are
api() {
  (
    set -a
    . "$repo/backend/.env.test"
    DATABASE_URL=postgresql://user:password@$name-db:5432/check
    S3_ENDPOINT=http://$name-storage:8333
    LOG_LEVEL=info
    set +a
    settings=$(sed -n 's/^\([A-Z][A-Z0-9_]*\)=.*/-e \1/p' "$repo/backend/.env.test")
    # shellcheck disable=SC2086 # one -e NAME for each setting
    exec "$docker" run --name "$name-api" --network "$name" $settings "$@"
  )
}

# Over TCP: the first start's temporary server answers on the socket only
wait_for "$docker" exec "$name-db" pg_isready -h 127.0.0.1 -U user ||
  fail "Postgres didn't start"
# Any answer (403 without credentials) means the storage is up. The image's
# own Bun asks: it has no curl
wait_for "$docker" run --rm --network "$name" "$image" \
  bun -e "await fetch('http://$name-storage:8333')" ||
  fail "The storage didn't answer, or the image doesn't run Bun"

api --rm "$migrations" || fail "The migrations' image can't apply them"

api -d "$image" >/dev/null || fail "The API's image doesn't start"
# Ends at once when the API has
answers() {
  [ "$("$docker" inspect -f '{{.State.Running}}' "$name-api")" = true ] ||
    return 0
  "$docker" exec "$name-api" bun -e \
    "process.exit((await fetch('http://127.0.0.1:3000/check/status')).ok ? 0 : 1)"
}
wait_for answers &&
  [ "$("$docker" inspect -f '{{.State.Running}}' "$name-api")" = true ] || {
  "$docker" logs "$name-api" >&2
  fail "The API in the image doesn't answer /check/status"
}
echo "The images apply the migrations, and the API answers /check/status"
