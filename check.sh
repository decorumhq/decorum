#!/usr/bin/env bash
# Builds the core, checks its proofs, renders the SDK's copy of it, and runs every test.
# Run it after any change in core/. What it regenerates belongs in the same commit.
set -euo pipefail
cd "$(dirname "$0")"
seed=${SEED:-$(date +%s)}
unset SEED # The tests have a setting of the same name.
stored=conformance/traces.jsonl.gz
fresh=$(mktemp)
logs=$(mktemp -d)
trap 'rm -rf "$fresh" "$logs"' EXIT

echo "- the Lean core and its proofs"
(cd core && lake build --quiet)
decorum=core/.lake/build/bin

echo "- the generated TypeScript core"
(cd core && lake exe render typescript ../adapters/typescript/src/core.ts)

echo "- the stored traces"
"$decorum/traces" 1 30 60 > "$fresh"
gzip -dc "$stored" 2>/dev/null | cmp -s - "$fresh" || gzip -n -9 < "$fresh" > "$stored"

echo "- types, the code in the docs, and tests"
[ -d adapters/typescript/node_modules ] || (cd adapters/typescript && npm ci --silent)
(cd adapters/typescript && npm run --silent check && DECORUM_LOGS="$logs" npm test --silent)

echo "- the conversations of the tests, in Lean and in TypeScript"
cat "$logs"/*.jsonl | "$decorum/again" | node adapters/typescript/test/replay.ts | grep -o ".* all the same"

echo "- new random conversations, in Lean and in TypeScript (SEED=$seed)"
"$decorum/traces" "$seed" 200 80 | node adapters/typescript/test/replay.ts | grep -o ".* all the same"
