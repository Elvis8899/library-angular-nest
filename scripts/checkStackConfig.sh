#!/bin/sh
# Reads production's nginx, Prometheus and Grafana files (.docker/) with the
# programs that run them, at the compose file's versions, so a mistake stops
# here and not on the server: nginx and promtool test theirs, and Grafana
# starts with its provisioning and dashboards, has to have loaded all of
# them, and evaluates each alert rule against that Prometheus, whose answers
# are empty (healthy alone proves little: Grafana starts with a rule that can
# never run, and without a broken dashboard). CI runs it before a deploy.
# Nothing is published on the host, so it runs beside the dev stack:
# scripts/checkStackConfig.sh, with DOCKER=podman where there's no Docker.
# Needs jq.
docker=${DOCKER:-docker}
repo=$(cd "$(dirname "$0")/.." && pwd)
stack=$repo/.docker
compose=$stack/docker-compose.yml
name=stack-config-check-$$
settings=$(mktemp) || exit 1

cleanup() {
  for container in grafana prometheus; do
    "$docker" rm -fv "$name-$container" >/dev/null 2>&1
  done
  "$docker" network rm "$name" >/dev/null 2>&1
  rm -f "$settings"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

fail() {
  echo "$1" >&2
  exit 1
}

command -v jq >/dev/null || fail "This check needs jq"

# The image a file names, with its version: image_in <file> <name>
image_in() {
  found=$(sed -n "s#^\(FROM\| *image:\)  *\($2:[^ ]*\).*#\2#p" "$1")
  [ -n "$found" ] || fail "${1#"$repo"/} names no $2 image"
  echo "$found"
}
nginx=$(image_in "$repo/frontend/.docker/Dockerfile" nginx) || exit 1
prometheus=$(image_in "$compose" prom/prometheus) || exit 1
grafana=$(image_in "$compose" grafana/grafana) || exit 1

# Tries a command once a second, for a minute, while the container runs:
# wait_for <container> <command>
wait_for() {
  container=$1
  shift
  tries=60
  until "$@" >/dev/null 2>&1; do
    tries=$((tries - 1))
    [ "$tries" -gt 0 ] || return 1
    [ "$("$docker" inspect -f '{{.State.Running}}' "$container")" = true ] ||
      return 1
    sleep 1
  done
}

# The config proxies to addresses, never names: nginx resolves a name once, as
# it starts, and doesn't start without it, so one fails here too. The
# certificate is a throwaway, where certbot puts the real one
"$docker" run --rm --network none \
  -v "$stack/nginx.conf:/etc/nginx/nginx.conf:ro,z" "$nginx" sh -c '
    site=/etc/letsencrypt/live/site
    mkdir -p "$site" &&
      openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=check \
        -keyout "$site/privkey.pem" -out "$site/fullchain.pem" 2>/dev/null &&
      nginx -t -q' ||
  fail "nginx can't start with .docker/nginx.conf (above)"
echo "nginx takes nginx.conf"

# As the compose file's entrypoint: DOMAIN put in by sed
prometheus() {
  command=$1
  shift
  "$docker" run --network "$name" --entrypoint /bin/sh \
    -v "$stack/prometheus/prometheus.prod.yml:/etc/prometheus/prometheus.prod.yml:ro,z" \
    "$@" "$prometheus" -c "sed 's/__DOMAIN__/example.com/g' \
      /etc/prometheus/prometheus.prod.yml > /prometheus/prometheus.yml && $command"
}
# No way out: Prometheus's probes and Grafana's update checks stay in
"$docker" network create --internal "$name" >/dev/null || exit 1
checked=$(prometheus 'exec promtool check config /prometheus/prometheus.yml' --rm 2>&1) || {
  echo "$checked" >&2
  fail "Prometheus can't start with .docker/prometheus/prometheus.prod.yml (above)"
}
prometheus 'exec /bin/prometheus --config.file=/prometheus/prometheus.yml \
  --storage.tsdb.path=/prometheus --web.route-prefix=/prometheus' \
  -d --name "$name-prometheus" --network-alias prometheus >/dev/null || exit 1
wait_for "$name-prometheus" "$docker" exec "$name-prometheus" \
  wget -qO- http://127.0.0.1:9090/prometheus/-/ready || {
  "$docker" logs --tail 10 "$name-prometheus" >&2
  fail "Prometheus doesn't start with .docker/prometheus/prometheus.prod.yml (above)"
}
echo "Prometheus takes prometheus.prod.yml"

# The grafana service's environment in the compose file, so a variable the
# provisioning reads and the service doesn't have fails here; what comes from
# .docker/.env (the admin's password) is this
standin=stack-check
sed -n '/^  grafana:$/,/^  [a-z]/s/^      \([A-Z][A-Z0-9_]*\): */\1=/p' "$compose" |
  sed -e 's/\${DOMAIN[^}]*}/example.com/' -e "s/\${[^}]*}/$standin/g" \
    -e 's/="\(.*\)"$/=\1/' >"$settings"

# Its data in memory: the first start writes hundreds of migrations
"$docker" run -d --name "$name-grafana" --network "$name" \
  -v "$stack/grafana/provisioning:/etc/grafana/provisioning:ro,z" \
  -v "$stack/grafana/dashboards:/var/lib/grafana/dashboards:ro,z" \
  --env-file "$settings" --tmpfs /tmp:mode=1777 -e GF_PATHS_DATA=/tmp/grafana \
  -e GF_PLUGINS_PREINSTALL_DISABLED=true "$grafana" >/dev/null || exit 1

# A path of its API: api <path> [curl's options]
api() {
  path=$1
  shift
  "$docker" exec -i "$name-grafana" \
    curl -s -u "admin:$standin" "$@" "http://127.0.0.1:3000$path"
}

# Grafana repeats what stopped it in many lines, each ending with it
wait_for "$name-grafana" api /api/health -f || {
  "$docker" logs "$name-grafana" 2>&1 | grep -E '^Error:|level=error' |
    tail -n 1 | sed 's/.*failure: //' >&2
  fail "Grafana doesn't start with .docker/grafana/ (above)"
}

# Fails unless Grafana loaded as many as the files have:
# loaded <what> <expected> <path> <jq, the number in its answer>
loaded() {
  [ "$2" -gt 0 ] || fail "No $1 in .docker/grafana/"
  count() { [ "$(api "$3" | jq "$4")" = "$2" ]; }
  tries=10
  until count "$@"; do
    tries=$((tries - 1))
    [ "$tries" -gt 0 ] || {
      # Less its complaint of having no plugins folder to read
      "$docker" logs "$name-grafana" 2>&1 |
        grep -E '^logger=provisioning.*level=(warn|error)' |
        grep -v '^logger=provisioning.plugins' >&2
      fail "Grafana loaded $(api "$3" | jq "$4") of the $2 $1 in .docker/grafana/ (a repeated uid counts once; what it logged, if anything, is above)"
    }
    sleep 1
  done
}
# An app that adds contact points or notification policies counts them here
loaded "alert rules" \
  "$(grep -cE '^ *(- )?uid: ' "$stack/grafana/provisioning/alerting/rules.yml")" \
  /api/v1/provisioning/alert-rules length
loaded dashboards "$(find "$stack/grafana/dashboards" -name '*.json' | wc -l)" \
  '/api/search?type=dash-db' length

# Each rule evaluated once. It has no data, which is an answer; a query or a
# condition that can't run is an error
broken=$(api /api/v1/provisioning/alert-rules | jq -c '.[]' |
  while read -r rule; do
    answer=$(printf '%s\n' "$rule" |
      jq -c '{ data, condition, now: (now | todate) }' |
      api /api/v1/eval -H 'Content-Type: application/json' -d @-)
    printf '%s\n' "$answer" |
      jq -e '.results and ([.results[].error // empty] == [])' >/dev/null ||
      printf '  %s: %s\n' "$(printf '%s\n' "$rule" | jq -r .uid)" \
        "$(printf '%s\n' "$answer" |
          jq -r '.message // ([.results[].error // empty] | first)')"
  done)
[ -z "$broken" ] || fail "Alert rules in rules.yml that can't run:
$broken"

# And each data source a dashboard's panel names
for uid in $(jq -r '.. | objects | .datasource? | objects | .uid // empty' \
  "$stack"/grafana/dashboards/*.json | sort -u); do
  api "/api/datasources/uid/$uid" -f >/dev/null ||
    fail "A dashboard names the data source $uid, which .docker/grafana/provisioning/datasources/ doesn't have: $(grep -l "\"uid\": *\"$uid\"" "$stack"/grafana/dashboards/*.json | xargs -n1 basename | tr '\n' ' ')"
done
echo "Grafana loads its files, and every alert rule runs"
