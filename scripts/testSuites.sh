#!/bin/sh
# Runs the full suites, with their coverage thresholds, of the parts named
# (kit, contracts, backend, frontend; all when none is), at once: a line for
# each that passes, the end of the output of each that fails. `bun run test`
# runs it, and the pre-push hook with the parts a push touches. The kit's and
# the contracts' packages are built first, since the suites import the
# builds. The apps' run after their whole lint: the pre-commit hook lints
# nothing, and a type changed in one file can break a rule in another. The
# frontend's after Stylelint too. Where the shell has no Bun,
# run it as it is: scripts/withBun.sh finds one.
#
# The kit's leaves out kit:peers, which fails by design while a changeset
# with a minor is pending: CI's version job moves the peers and checks them
cd "$(dirname "$0")/.." || exit 1

kit=
contracts=
backend=
frontend=
[ $# -gt 0 ] || set -- kit contracts backend frontend
for part in "$@"; do
  case $part in
    kit) kit=1 ;;
    contracts) contracts=1 ;;
    backend) backend=1 ;;
    frontend) frontend=1 ;;
    *) echo "usage: testSuites.sh [kit] [contracts] [backend] [frontend]" >&2; exit 2 ;;
  esac
done

run_in() {
  sh scripts/withBun.sh "$@"
}
run_script() {
  dir=$1
  shift
  run_in "$dir" bun run --silent "$@"
}

logs=$(mktemp -d) || exit 1
trap 'rm -rf "$logs"' EXIT
trap 'exit 1' INT TERM

# A Bun to run them with, or the reason there's none
run_in . bun --version >/dev/null || exit 1

if [ -n "$backend" ]; then
  # The backend's specs need Postgres and the storage (S3, on 8333)
  if ! run_in backend bun -e '
    const net = require("node:net");
    const open = (port) => new Promise((ok, fail) =>
      net.connect(port, "localhost").on("connect", ok).on("error", fail));
    Promise.all([open(5432), open(8333)]).then(() => process.exit(0), () => process.exit(1));
  ' >/dev/null 2>&1; then
    echo "tests: the backend's tests need Postgres and the storage, which aren't answering on 5432 and 8333."
    echo "Start them (docker compose -f .docker/docker-compose-dev.yml up postgres storage -d) and run this again."
    exit 1
  fi
fi

if ! { run_script . kit:build && run_script . contracts:build; } >"$logs/build" 2>&1; then
  echo "tests: the kit's and the contracts' packages don't build; the end of the output:"
  tail -n 40 "$logs/build"
  exit 1
fi

# The suites share the threads: 3/8 for the backend, 2/8 for the frontend and
# for the kit, whose packages run one after the other, at least one each
threads=$(nproc 2>/dev/null || echo 8)
workers() {
  count=$((threads * $1 / 8))
  [ "$count" -ge 1 ] || count=1
  echo "$count"
}

pids=
if [ -n "$kit" ]; then
  (export VITEST_MAX_WORKERS="$(workers 2)"; run_script . kit:specs) >"$logs/kit" 2>&1 &
  pids="$pids $!:kit"
fi
if [ -n "$contracts" ]; then
  (export VITEST_MAX_WORKERS=1; run_script packages/contracts test) >"$logs/contracts" 2>&1 &
  pids="$pids $!:contracts"
fi
if [ -n "$backend" ]; then
  # The test database first: a new Postgres has none, and the pushed commits
  # may bring a migration (quick when there's nothing to apply)
  (export VITEST_MAX_WORKERS="$(workers 3)"; run_script backend lint:check && run_script backend test:migrate && run_script backend test:cov) >"$logs/backend" 2>&1 &
  pids="$pids $!:backend"
fi
if [ -n "$frontend" ]; then
  (export VITEST_MAX_WORKERS="$(workers 2)"; run_script frontend lint:check && run_script frontend lint:styles && run_script frontend test --watch=false) >"$logs/frontend" 2>&1 &
  pids="$pids $!:frontend"
fi

echo "tests: the full suites of:$(printf '%s' "$pids" | sed 's/ [0-9]*:/ /g')"
failed=
for each in $pids; do
  if wait "${each%%:*}"; then
    echo "tests: ${each#*:} passed"
  else
    failed="$failed ${each#*:}"
    echo "tests: ${each#*:} FAILED; the end of its output:"
    tail -n 40 "$logs/${each#*:}"
  fi
done

if [ -n "$failed" ]; then
  echo "tests: failed:$failed"
  exit 1
fi
