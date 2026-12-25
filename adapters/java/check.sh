#!/usr/bin/env bash
# Compiles without warnings, runs the tests, and replays the recordings in the files that are given.
set -euo pipefail
cd "$(dirname "$0")"
source ../needs.sh
needs "Java 21 or newer" javac --release 21 -version
needs "Maven" mvn --version
mvn -q -B test
grep -ho "Tests run: [0-9]*, Failures: [0-9]*" target/surefire-reports/*.txt
if [ "${OS:-}" = Windows_NT ]; then to=";"; else to=":"; fi
for lines in "$@"; do java -cp "target/classes${to}target/test-classes" com.decorumhq.decorum.conformance.Replay < "$lines"; done
