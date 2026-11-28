#!/usr/bin/env bash
# The full local check, printing only a pass/fail line per step and the tail of any failing step.
# Usage: scripts/dev/check-all.sh [--no-e2e]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
fail=0
run() { # name, command...
  local name="$1"; shift; local log; log="$(mktemp)"
  if "$@" >"$log" 2>&1; then echo "  ok    $name"; else echo "  FAIL  $name"; tail -n 15 "$log" | sed 's/^/        /'; fail=1; fi
  rm -f "$log"
}
run typecheck npm run typecheck
run "unit tests" npm test
run "npm audit" npm audit
run "action pins" npm run verify:pins
run build npm run build
if [ "${1:-}" != "--no-e2e" ]; then
  if [ "$(uname)" = "Linux" ] && command -v xvfb-run >/dev/null; then run "e2e (real app)" xvfb-run -a node tests/e2e/e2e.mjs; else run "e2e (real app)" node tests/e2e/e2e.mjs; fi
fi
[ "$fail" = 0 ] && echo "ALL CHECKS PASSED" || { echo "SOME CHECKS FAILED"; exit 1; }
