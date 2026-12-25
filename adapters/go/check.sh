#!/usr/bin/env bash
# Checks the layout, vets the code, runs the tests, and replays the recordings in the files that are given.
# LINT=no only runs the tests and the recordings.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
needs "Go" go version
if [ "${LINT:-yes}" != no ]; then
  test -z "$(gofmt -l . | tee /dev/stderr)"
  go vet ./...
fi
# Go would take an old result from its cache, even if a recording is different now.
go test -count=1 ./...
for lines in "$@"; do go run ./internal/conformance < "$lines"; done
