#!/usr/bin/env bash
# After a release is merged into master, bring dev level with it: records master as merged into dev, keeps dev's code, and takes only
# the release bookkeeping from master (version, CHANGELOG.md, .release-base). Run it on a clean checkout, then open the PR with open-pr.sh.
# Usage: scripts/dev/sync-after-release.sh <ticket#>      (branch: <ticket#>-sync-master-into-dev, cut from origin/dev; nothing is pushed here)
set -euo pipefail
ticket="${1:-}"; [[ "$ticket" =~ ^[0-9]+$ ]] || { echo "Usage: $0 <ticket-number>" >&2; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Working tree is not clean." >&2; exit 1; }
git fetch -q origin
branch="$ticket-sync-master-into-dev"
git checkout -q -b "$branch" origin/dev
git merge -q -s ours --no-edit -m "Merge master into dev after release (#$ticket)" origin/master   # dev's tree wins; master joins the history
git checkout -q origin/master -- CHANGELOG.md .release-base
version="$(git show origin/master:package.json | sed -n 's/^  "version": "\(.*\)",$/\1/p' | head -1)"
npm version "$version" --no-git-tag-version --allow-same-version >/dev/null
git add -A
git diff --cached --quiet || git commit -q -m "chore: sync release bookkeeping from master (v$version) (#$ticket)"
echo "Branch $branch ready (version $version). Files that differ from dev:"; git diff --stat origin/dev | tail -6
echo "Next: scripts/dev/open-pr.sh $ticket \"Sync dev with master after v$version\" body.md"
