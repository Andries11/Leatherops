#!/usr/bin/env bash
# Pull ONE bad version out of master and publish the result as a new version, via a PR. Nothing is pushed to dev or master.
# Usage: scripts/rollback.sh <bad-version> <new-version>      e.g. scripts/rollback.sh 0.3.0 0.3.1
#
# Because every version is a single commit, this is a plain `git revert` of that commit on a branch cut from master
# ("rollback/v<bad>-in-v<new>"). Later versions are kept. If later versions changed the same code the revert can conflict:
# the script then stops and pushes nothing. To go back to a version WITHOUT changing history, just check out its tag.
# After the PR is squash-merged the Release workflow tags and builds it. dev is NOT changed: fix dev with its own ticket and PR.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib/remote-tags.sh"

BAD="${1:-}"; NEW="${2:-}"; REMOTE="${REMOTE:-origin}"
[[ "$BAD" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$NEW" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Usage: $0 <bad-version> <new-version>"; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Working tree is not clean."; exit 1; }
git fetch -q "$REMOTE" --tags
# Whether a version is released is decided by GitHub's tags, not the local clone (#37).
remote_tag_exists "$REMOTE" "$BAD" || { [[ $? -eq 2 ]] && exit 1; echo "Tag v$BAD does not exist."; exit 1; }
if remote_tag_exists "$REMOTE" "$NEW"; then echo "v$NEW already exists."; exit 1; fi
BRANCH="rollback/v$BAD-in-v$NEW"
if git show-ref --verify --quiet "refs/heads/$BRANCH" || git ls-remote --exit-code --heads "$REMOTE" "$BRANCH" >/dev/null 2>&1; then echo "Branch $BRANCH already exists."; exit 1; fi
BAD_COMMIT="$(git rev-list -n1 "v$BAD")"
MASTER="$REMOTE/master"
git merge-base --is-ancestor "$BAD_COMMIT" "$MASTER" || { echo "v$BAD is not on master."; exit 1; }

ORIG="$(git rev-parse --abbrev-ref HEAD)"; [[ "$ORIG" != "HEAD" ]] || ORIG="$(git rev-parse HEAD)"
cleanup() { git revert --abort 2>/dev/null || true; git reset -q --hard 2>/dev/null || true; git clean -fdq 2>/dev/null || true; git checkout -q "$ORIG" 2>/dev/null || true; git branch -D "$BRANCH" >/dev/null 2>&1 || true; }
trap 'cleanup' ERR
trap 'cleanup; exit 130' INT TERM HUP   # Ctrl-C and friends clean up too (#76)

git checkout -q -b "$BRANCH" "$MASTER"
# Version bookkeeping files change in EVERY release, so they would always conflict: keep master's copies and only fail on real source files.
if ! REVERT_OUT="$(git revert --no-commit "$BAD_COMMIT" 2>&1)"; then
  # A conflict leaves REVERT_HEAD behind and is handled below. Any other failure (for example a merge commit, which needs -m) must stop here,
  # otherwise only the version bookkeeping would be committed as "Reverted vX" (#76).
  [[ -f "$(git rev-parse --git-path REVERT_HEAD)" ]] || { echo "git revert failed for a reason that is not a conflict, so v$BAD could not be reverted: $REVERT_OUT"; false; }
fi
for f in CHANGELOG.md package.json package-lock.json .release-base; do git checkout -q "$MASTER" -- "$f" 2>/dev/null || true; done
if [[ -n "$(git diff --name-only --diff-filter=U)" ]]; then
  echo "Reverting v$BAD conflicts with later changes in: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
  echo "Nothing was pushed. Resolve by hand on a branch."
  false
fi

npm version "$NEW" --no-git-tag-version --allow-same-version >/dev/null
{ head -n 2 CHANGELOG.md; printf '## v%s - %s\n\n- Reverted v%s (introduced an issue)\n\n' "$NEW" "$(date +%Y-%m-%d)" "$BAD"; tail -n +3 CHANGELOG.md; } > CHANGELOG.tmp && mv CHANGELOG.tmp CHANGELOG.md
git add -A
git commit -q -m "Release v$NEW" -m "Revert v$BAD (introduced an issue)."
git push -q -u "$REMOTE" "$BRANCH"
trap - ERR INT TERM HUP
git checkout -q "$ORIG"

echo
echo "Pushed branch $BRANCH (one commit on top of master, reverting v$BAD)."
echo "Next, on GitHub: open a pull request  $BRANCH -> master  titled 'Release v$NEW'  and choose SQUASH AND MERGE."
echo "Remember: dev still contains the bad change. Fix it there with its own ticket and PR."
