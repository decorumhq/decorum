#!/usr/bin/env bash
# Checks the layout, compiles without warnings, runs the tests, and replays the recordings in the files that are given.
# LINT=no doesn't check the layout, which depends on the version of Elixir.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
needs "Elixir 1.18 or newer" elixir -e 'Version.match?(System.version(), ">= 1.18.0") || System.halt(1)'
export MIX_ENV=test
[ "${LINT:-yes}" = no ] || mix format --check-formatted
mix compile --warnings-as-errors
mix test
for lines in "$@"; do elixir --erl -noinput -pa _build/test/lib/decorum_ai/ebin -e DecorumAI.Conformance.Replay.main < "$lines"; done
