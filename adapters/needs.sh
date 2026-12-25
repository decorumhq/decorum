# shellcheck shell=bash
# The check.sh of every language reads this file.

# `needs "Go" go version` goes on if the command works. If it doesn't, the language can't be checked. That's an error in CI, but on your own
# computer you may only have the languages that you work on.
needs() {
  if "${@:2}" > /dev/null 2>&1; then return; fi
  echo "$(basename "$PWD") isn't checked, because $1 is missing. CONTRIBUTING.md lists what you need."
  if [ -n "${CI:-}" ]; then exit 1; else exit 0; fi
}
