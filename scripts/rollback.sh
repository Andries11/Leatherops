#!/usr/bin/env bash
# Pull ONE bad version out of master and publish the result as a new version.
# Usage: scripts/rollback.sh <bad-version> <new-version> [--no-push]   e.g. scripts/rollback.sh 0.3.0 0.3.1
#
# Because every version is a single commit, this is a plain `git revert` of that commit. Later versions are kept.
# If later versions touched the same code, the revert can conflict: the script stops and leaves master untouched.
# To go back to a stable version WITHOUT changing history instead, just check out its tag: git checkout v0.2.0
set -euo pipefail

BAD="${1:-}"; NEW="${2:-}"; PUSH=1; [[ "${3:-}" == "--no-push" ]] && PUSH=0
[[ "$BAD" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$NEW" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Usage: $0 <bad-version> <new-version> [--no-push]"; exit 1; }
REMOTE="${REMOTE:-origin}"
[[ -z "$(git status --porcelain)" ]] || { echo "Working tree is not clean."; exit 1; }
git fetch -q "$REMOTE" --tags
git rev-parse -q --verify "refs/tags/v$BAD" >/dev/null || { echo "Tag v$BAD does not exist."; exit 1; }
git rev-parse -q --verify "refs/tags/v$NEW" >/dev/null && { echo "v$NEW already exists."; exit 1; }
BAD_COMMIT="$(git rev-list -n1 "v$BAD")"

git checkout -q master
git pull -q --ff-only "$REMOTE" master 2>/dev/null || true
git merge-base --is-ancestor "$BAD_COMMIT" master || { echo "v$BAD is not on master."; exit 1; }

# Revert the code. Version bookkeeping files change in EVERY release, so they would always conflict:
# keep master's current copies of them and only fail if real source files conflict.
git revert --no-commit "$BAD_COMMIT" >/dev/null 2>&1 || true
git checkout -q HEAD -- CHANGELOG.md package.json package-lock.json
if [[ -n "$(git diff --name-only --diff-filter=U)" ]]; then
  echo "Reverting v$BAD conflicts with later changes in: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
  git revert --abort 2>/dev/null || git reset -q --hard HEAD
  echo "master was not changed. Resolve by hand on a branch."
  exit 1
fi
npm version "$NEW" --no-git-tag-version --allow-same-version >/dev/null
{ head -n 2 CHANGELOG.md; printf "## v$NEW - $(date +%Y-%m-%d)\n\n- Reverted v$BAD (introduced an issue)\n\n"; tail -n +3 CHANGELOG.md; } > CHANGELOG.tmp && mv CHANGELOG.tmp CHANGELOG.md
git add -A
git commit -q -m "Release v$NEW" -m "Revert v$BAD (introduced an issue)."
git tag -a "v$NEW" -m "Release v$NEW (reverts v$BAD)"

git checkout -q dev
git merge -q master -m "chore: sync master v$NEW (revert of v$BAD) into dev" || { git merge --abort; echo "Merge into dev conflicted: merge master into dev by hand."; exit 1; }

if [[ $PUSH == 1 ]]; then git push "$REMOTE" master "v$NEW" dev; else echo "Created v$NEW locally. Push: git push $REMOTE master v$NEW dev"; fi
