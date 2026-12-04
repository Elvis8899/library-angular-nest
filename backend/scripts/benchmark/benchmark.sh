#!/bin/sh
# Compares runtimes on one machine (Grupo Terra's backend/scripts/benchmark,
# trimmed to what the Bun trial measures): run it once per tree and start
# command, alternating the order.
#   startup  spawn of the API to `GET /check/status` answering, STARTUP_RUNS
#            times (api.mjs --startup-only)
#   api      RUNS fresh starts, each: RSS idle after IDLE s, after a warm-up
#            (200 requests), after a DURATION s load on GET /v1/bookInfos at
#            CONNECTIONS keep-alive connections, with req/s and p50/p99
#   test     the whole suite without coverage, TEST_CMD, RUNS times
# Usage: benchmark.sh <backend folder> <start command> <test command>
#   e.g. benchmark.sh /usr/src/app/backend "bun src/main.ts" \
#          "bun --env-file=.env.test --bun vitest run"
# Needs Node (api.mjs) and whatever the commands run. The API runs against
# BENCH_DATABASE_URL, migrated and seeded beforehand, with .env.test's other
# settings and NODE_ENV=production; the suite against .env.test's database,
# migrated beforehand. Settings (env): STEPS="startup api test", RUNS=3,
# STARTUP_RUNS=5, IDLE=30, DURATION=10, CONNECTIONS=10, VITEST_MAX_WORKERS=4,
# API_PORT=3901, API_METRICS_PORT=9901, BENCH_S3_ENDPOINT (S3_ENDPOINT's
# override), OUT
set -eu

DIR=$(cd "${1:?usage: benchmark.sh <backend folder> <start command> <test command>}" && pwd)
START_CMD=${2:?start command}
TEST_CMD=${3:?test command}
HERE=$(cd "$(dirname "$0")" && pwd)
STEPS=${STEPS:-startup api test}
RUNS=${RUNS:-3}
STARTUP_RUNS=${STARTUP_RUNS:-5}
IDLE=${IDLE:-30}
DURATION=${DURATION:-10}
CONNECTIONS=${CONNECTIONS:-10}
export VITEST_MAX_WORKERS=${VITEST_MAX_WORKERS:-4}
API_PORT=${API_PORT:-3901}
API_METRICS_PORT=${API_METRICS_PORT:-9901}
BENCH_DATABASE_URL=${BENCH_DATABASE_URL:?set BENCH_DATABASE_URL}
OUT=${OUT:-/tmp/benchmark-$(date +%Y%m%d-%H%M%S).txt}
RAW=$(mktemp)
cd "$DIR"

log() { echo "$*" | tee -a "$RAW" >&2; }
record() { echo "$1 $2" >> "$RAW"; echo "  $1 = $2" >&2; }
now_ms() { node -e 'console.log(Date.now())'; }
api_env() {
  set -a; . ./.env.test; set +a
  export DATABASE_URL="$BENCH_DATABASE_URL" NODE_ENV=production LOGIN_RATE_LIMIT=100000
  if [ -n "${BENCH_S3_ENDPOINT:-}" ]; then export S3_ENDPOINT="$BENCH_S3_ENDPOINT"; fi
}

log "# $DIR, start: $START_CMD, test: $TEST_CMD"
log "# $(date -Iseconds), node $(node --version), bun $(bun --version 2>/dev/null || echo none), $(nproc) threads, $(uname -r)"

for step in $STEPS; do
  case $step in
    startup)
      for i in $(seq "$STARTUP_RUNS"); do
        json=$( (api_env && node "$HERE/api.mjs" --cmd "$START_CMD" --port "$API_PORT" --metrics-port "$API_METRICS_PORT" --startup-only) )
        record startup_ms "$(echo "$json" | node -pe 'JSON.parse(require("fs").readFileSync(0)).startupMs.toFixed(0)')"
      done
      ;;
    api)
      for i in $(seq "$RUNS"); do
        json=$( (api_env && node "$HERE/api.mjs" --cmd "$START_CMD" --port "$API_PORT" --metrics-port "$API_METRICS_PORT" \
          --idle "$IDLE" --duration "$DURATION" --connections "$CONNECTIONS") )
        log "# api $json"
        for field in rssIdleMb rssWarmMb rssAfterLoadMb load.reqPerSec load.p50Ms load.p99Ms load.errors; do
          record "$field" "$(echo "$json" | node -pe "const r = JSON.parse(require('fs').readFileSync(0)); (+r.${field}).toFixed(2)")"
        done
      done
      ;;
    test)
      for i in $(seq "$RUNS"); do
        start=$(now_ms)
        sh -c "$TEST_CMD" > /dev/null 2>&1 || { echo "failed: $TEST_CMD" >&2; exit 1; }
        record test_s "$(node -e "console.log(((Date.now() - $start) / 1000).toFixed(2))")"
      done
      ;;
    *) echo "unknown step $step" >&2; exit 1 ;;
  esac
done

{
  cat "$RAW"
  echo "# summary: metric median [min-max] (n)"
  grep -v '^#' "$RAW" | node -e '
    const runs = new Map();
    for (const line of require("fs").readFileSync(0, "utf8").trim().split("\n")) {
      const [metric, value] = line.split(" ");
      runs.set(metric, [...(runs.get(metric) ?? []), Number(value)]);
    }
    for (const [metric, values] of runs) {
      const s = [...values].sort((a, b) => a - b);
      const median = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
      console.log(`${metric} ${median} [${s[0]}-${s[s.length - 1]}] (${s.length})`);
    }'
} > "$OUT"
rm -f "$RAW"
cat "$OUT"
