#!/usr/bin/env bash
# Checks the layout, runs clippy and the tests, and replays the recordings in the files that are given.
# LINT=no only runs the tests and the recordings.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
needs "Rust" cargo --version
if [ "${LINT:-yes}" != no ]; then
  needs "rustfmt" cargo fmt --version
  needs "clippy" cargo clippy --version
  cargo fmt --check
  cargo clippy --quiet --tests -- -D warnings
fi
cargo test --quiet --release --test replay
for lines in "$@"; do cargo test --quiet --release --test replay -- - < "$lines"; done
