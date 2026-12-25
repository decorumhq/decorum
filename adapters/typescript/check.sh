#!/usr/bin/env bash
# Checks the types and the code in the docs, runs the tests, and replays the recordings in the files that are given.
# LINT=no only runs the tests and the recordings.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
needs "Node 24 or newer" node -e "process.exit(parseInt(process.versions.node) < 24 ? 1 : 0)"
needs "npm" npm --version
[ -d node_modules ] || npm ci --loglevel=error
[ "${LINT:-yes}" = no ] || npm run --silent check
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
DECORUM_LOGS=$logs npm test --silent
# Lean runs the conversations of the tests again, and has to come to the same states.
again=../../core/.lake/build/bin/again
if [ -x "$again" ]; then cat "$logs"/*.jsonl | "$again" | node test/replay.ts; fi
for lines in "$@"; do node test/replay.ts < "$lines"; done
