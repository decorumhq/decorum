#!/usr/bin/env bash
# Compiles without warnings, runs the tests, and replays the recordings in the files that are given.
# CXX=g++-14 takes another compiler, and BUILD=folder keeps its files apart.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
build=${BUILD:-build}
needs "CMake" cmake --version
# On Windows, CMake finds Visual Studio by itself.
[ "${OS:-}" = Windows_NT ] || needs "a compiler for C++" "${CXX:-c++}" --version
cmake -B "$build" -S . > /dev/null
cmake --build "$build" --config Release --parallel 8
ctest --test-dir "$build" -C Release --output-on-failure
replay=$(find "$build" -type f "(" -name replay -o -name replay.exe ")" | head -1)
for lines in "$@"; do "$replay" < "$lines"; done
