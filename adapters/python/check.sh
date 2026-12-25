#!/usr/bin/env bash
# Checks the layout and the types, runs the tests, and replays the recordings in the files that are given.
# LINT=no only runs the tests and the recordings, and PYTHON=python3.11 takes another version than python3.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
python=${PYTHON:-python3}
export PYTHONPATH=src PYTHONDONTWRITEBYTECODE=1
needs "Python 3.11 or newer" "$python" -c "import sys; sys.exit(sys.version_info < (3, 11))"
if [ "${LINT:-yes}" != no ]; then
  needs "ruff" ruff --version
  needs "mypy" mypy --version
  ruff format --check --quiet .
  ruff check --quiet .
  mypy
fi
"$python" -W error -m unittest discover -s tests
for lines in "$@"; do "$python" tests/replay.py < "$lines"; done
