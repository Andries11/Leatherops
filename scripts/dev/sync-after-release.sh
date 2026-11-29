#!/usr/bin/env bash
# After a release is merged into master, bring dev's release bookkeeping level with it: keeps ALL of dev's code and takes only the version,
# CHANGELOG.md and .release-base from master. Run it on a clean checkout, then open the PR with open-pr.sh.
# It does NOT make master's commits ancestors of dev: this repository allows only SQUASH merges, which throw a merge commit away (#127), so a
# dev -> master pull request can never be made conflict-free. Releases use prepare-release.sh (a branch cut from master); to REVIEW dev against master use
# a review branch (see docs/BRANCHING.md).
# Usage: scripts/dev/sync-after-release.sh <ticket#>      (branch: <ticket#>-sync-master-into-dev, cut from origin/dev; nothing is pushed here)
set -euo pipefail
ticket="${1:-}"; [[ "$ticket" =~ ^[0-9]+$ ]] || { echo "Usage: $0 <ticket-number>" >&2; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Working tree is not clean." >&2; exit 1; }
git fetch -q origin
branch="$ticket-sync-master-into-dev"
git checkout -q -b "$branch" origin/dev
git checkout -q origin/master -- CHANGELOG.md .release-base
version="$(git show origin/master:package.json | sed -n 's/^  "version": "\(.*\)",$/\1/p' | head -1)"
npm version "$version" --no-git-tag-version --allow-same-version >/dev/null
git add -A
git diff --cached --quiet || git commit -q -m "chore: sync release bookkeeping from master (v$version) (#$ticket)"
echo "Branch $branch ready (version $version). Files that differ from dev:"; git diff --stat origin/dev | tail -6
echo "Next: scripts/dev/open-pr.sh $ticket \"Sync dev with master after v$version\" body.md"
