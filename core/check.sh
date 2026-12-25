#!/usr/bin/env bash
# Builds the core, checks its proofs, generates the code, and writes the recordings.
#
#   core/check.sh /tmp/recordings          generates the code of all languages
#   core/check.sh /tmp/recordings go rust  only of these two
#
# The folder gets the recordings that aren't stored in the repository: `conversations`, `fresh` and `texts`.
set -euo pipefail
mkdir -p "$1"
folder=$(cd "$1" > /dev/null && pwd)
cd "$(dirname "$0")"
command -v lake > /dev/null || { echo "Lean is missing. CONTRIBUTING.md says how to get it."; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
decorum=.lake/build/bin

echo "- the Lean core and its proofs"
lake build --quiet

echo "- the generated code"
lake exe render "${@:2}"

seed=${SEED:-$(date +%s)}
echo "- the recordings, with new random ones (SEED=$seed)"
# Only writes the file if its content has changed, because gzip isn't the same everywhere.
store() {
  local stored=../conformance/$1.jsonl.gz
  gzip -dc "$stored" 2> /dev/null | cmp -s - "$work/$1" || gzip -n -9 < "$work/$1" > "$stored"
}
"$decorum/operations" > "$work/operations"
store operations
"$decorum/traces" 1 30 60 > "$work/traces"
store traces
gzip -dc ../conformance/texts.jsonl.gz | "$decorum/texts" again > "$work/texts"
store texts
gzip -dc ../conformance/logs.jsonl.gz | "$decorum/again" > "$folder/conversations"
"$decorum/traces" "$seed" 200 80 > "$folder/fresh"
"$decorum/texts" "$seed" 60000 < "$work/texts" > "$folder/texts"
