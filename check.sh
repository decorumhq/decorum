#!/usr/bin/env bash
# Checks the core, generates the code from it, and lets every language check itself. `./check.sh go rust` only does it for these two.
# Run it after any change in core/. What it regenerates belongs in the same commit.
set -euo pipefail
cd "$(dirname "$0")"
languages=${*:-$(cd adapters && echo */)}
languages=${languages//\//}
for language in $languages; do
  [ -f "adapters/$language/check.sh" ] || { echo "There's no adapters/$language/check.sh"; exit 1; }
done
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

core/check.sh "$work" "$@"
unset SEED # The tests of TypeScript have a setting of the same name.

echo "- the languages, all at the same time"
mkdir "$work/said"
checks=()
for language in $languages; do
  "adapters/$language/check.sh" "$work/conversations" "$work/fresh" "$work/texts" > "$work/said/$language" 2>&1 &
  checks+=("$language $!")
done
failed=
for check in "${checks[@]}"; do
  read -r language id <<< "$check"
  if wait "$id"; then
    { grep -E "all the same|isn't checked" "$work/said/$language" || echo "passed"; } | sed "s/^/  $language: /"
  else
    sed "s/^/  $language: /" "$work/said/$language"
    failed="$failed $language"
  fi
done
[ -z "$failed" ] || { echo "Failed:$failed"; exit 1; }
