#!/usr/bin/env bash
# Bring the CURRENT branch up to date by merging origin/dev INTO it (never the other way, no history rewrite).
# Usage: scripts/dev/sync-branch.sh
# On conflicts it stops and lists the files with conflict markers so they can be resolved, then run: git add -A && git commit
set -euo pipefail
branch="$(git branch --show-current)"
case "$branch" in
  master|main|dev) echo "refusing: never run this on $branch" >&2; exit 1;;
esac
git fetch -q origin
if git merge --no-edit origin/dev >/dev/null 2>&1; then echo "$branch is up to date with origin/dev (merged cleanly)"; exit 0; fi
echo "conflicts in:"; git diff --name-only --diff-filter=U | while read -r f; do echo "  $f ($(grep -c '^<<<<<<<' "$f") block(s))"; done
exit 1
