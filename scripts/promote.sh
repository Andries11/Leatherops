#!/usr/bin/env bash
# Promote dev -> master as ONE versioned commit, tag it, and push.
# Usage: scripts/promote.sh <version> [--no-push]      e.g. scripts/promote.sh 0.2.0
#
# What it does:
#   1. requires a clean checkout of an up-to-date `dev`, and the tests/typecheck to pass
#   2. bumps package.json + CHANGELOG.md on dev (one "chore: release" commit)
#   3. creates ONE commit on master whose tree is exactly dev's, message = "Release vX.Y.Z" + the list of dev changes
#   4. tags it vX.Y.Z (annotated) and pushes master + tag (the tag triggers the installer release workflow)
#   5. links master back into dev (no content change) so dev's history stays connected
# Every version on master is therefore exactly one commit: `git bisect` over master finds the version that broke things.
set -euo pipefail

VERSION="${1:-}"; PUSH=1; [[ "${2:-}" == "--no-push" ]] && PUSH=0
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Usage: $0 <major.minor.patch> [--no-push]"; exit 1; }
TAG="v$VERSION"
REMOTE="${REMOTE:-origin}"

[[ "$(git rev-parse --abbrev-ref HEAD)" == "dev" ]] || { echo "Run this from the dev branch."; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Working tree is not clean."; exit 1; }
git fetch -q "$REMOTE" --tags
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null && { echo "$TAG already exists."; exit 1; }
if git rev-parse -q --verify "refs/remotes/$REMOTE/dev" >/dev/null; then
  [[ "$(git rev-parse HEAD)" == "$(git rev-parse "$REMOTE/dev")" ]] || { echo "dev is not in sync with $REMOTE/dev (push or pull first)."; exit 1; }
fi
LAST_TAG="$(git describe --tags --abbrev=0 --match 'v*' master 2>/dev/null || true)"
if [[ -n "$LAST_TAG" ]]; then
  # Refuse a version that is not newer than the last release.
  [[ "$(printf '%s\n%s\n' "${LAST_TAG#v}" "$VERSION" | sort -V | tail -1)" == "$VERSION" && "${LAST_TAG#v}" != "$VERSION" ]] || { echo "$TAG must be newer than $LAST_TAG."; exit 1; }
fi

echo "== Checks =="
[[ "${SKIP_CHECKS:-0}" == "1" ]] || { npm ci --silent && npm run --silent typecheck && npm test --silent; }

# Changes since the last release = dev commits not already contained in master.
CHANGES="$(git log --no-merges --pretty='- %s' "master..dev" | grep -v -E '^- (chore: release|Merge )' || true)"
[[ -n "$CHANGES" ]] || { echo "Nothing to release: dev has no new commits since master."; exit 1; }

echo "== Bump version and changelog on dev =="
npm version "$VERSION" --no-git-tag-version --allow-same-version >/dev/null
ENTRY="## v$VERSION - $(date +%Y-%m-%d)\n\n$CHANGES\n"
if [[ -f CHANGELOG.md ]]; then
  { head -n 2 CHANGELOG.md; printf "$ENTRY\n"; tail -n +3 CHANGELOG.md; } > CHANGELOG.tmp && mv CHANGELOG.tmp CHANGELOG.md
else
  printf "# Changelog\n\nEach version is exactly one commit on master.\n\n$ENTRY" > CHANGELOG.md
fi
git add package.json package-lock.json CHANGELOG.md
git commit -q -m "chore: release v$VERSION"

echo "== One squashed commit on master =="
git checkout -q master
git pull -q --ff-only "$REMOTE" master 2>/dev/null || true
git read-tree -u --reset dev          # master's tree becomes exactly dev's, whatever the history looks like
git commit -q -m "Release v$VERSION" -m "$CHANGES" --allow-empty
git tag -a "$TAG" -m "Release v$VERSION"

echo "== Link master into dev (no content change) =="
git checkout -q dev
git merge -q -s ours master -m "chore: sync master v$VERSION into dev"

if [[ $PUSH == 1 ]]; then
  git push "$REMOTE" master "$TAG" dev
  echo "Released $TAG. The tag starts the installer build in GitHub Actions."
else
  echo "Created $TAG locally (not pushed). Push with: git push $REMOTE master $TAG dev"
fi
