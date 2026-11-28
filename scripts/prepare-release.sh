#!/usr/bin/env bash
# Prepare a release ON dev: run checks, bump the version, write the changelog entry, push dev.
# Then open a pull request dev -> master titled "Release vX.Y.Z" and use SQUASH AND MERGE.
# The merge creates ONE commit on master; a workflow then tags it, builds the installer and syncs dev.
# Usage: scripts/prepare-release.sh <major.minor.patch>
set -euo pipefail
VERSION="${1:-}"; REMOTE="${REMOTE:-origin}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Usage: $0 <major.minor.patch>   (patch = fix, minor = feature, major = breaking)"; exit 1; }
[[ "$(git rev-parse --abbrev-ref HEAD)" == "dev" ]] || { echo "Run this from the dev branch."; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Working tree is not clean."; exit 1; }
git fetch -q "$REMOTE" --tags
[[ "$(git rev-parse HEAD)" == "$(git rev-parse "$REMOTE/dev")" ]] || { echo "dev is not in sync with $REMOTE/dev."; exit 1; }

LAST="$(git tag -l 'v*' | sed 's/^v//' | sort -V | tail -1)"
if [[ -n "$LAST" ]]; then
  [[ "$VERSION" != "$LAST" && "$(printf '%s\n%s\n' "$LAST" "$VERSION" | sort -V | tail -1)" == "$VERSION" ]] || { echo "Version $VERSION must be newer than the latest release v$LAST."; exit 1; }
fi
# Changes since the last release. After a squash merge the old dev commits are not ancestors of master,
# so measure from the last "sync master" merge on dev (made by the release workflow); first release: since master.
SYNC="$(git log --merges --grep='^chore: sync master' -1 --format=%H dev)"
RANGE="${SYNC:+$SYNC..dev}"; RANGE="${RANGE:-$REMOTE/master..dev}"
CHANGES="$(git log --no-merges --pretty='- %s' "$RANGE" | grep -v -E '^- (chore: (prepare release|sync)|Merge |wip)' || true)"
[[ -n "$CHANGES" ]] || { echo "Nothing to release: dev has no new commits since master."; exit 1; }

[[ "${SKIP_CHECKS:-0}" == "1" ]] || { npm ci --silent && npm run --silent typecheck && npm test --silent; }

trap 'git checkout -q -- package.json package-lock.json CHANGELOG.md 2>/dev/null || true' ERR
npm version "$VERSION" --no-git-tag-version --allow-same-version >/dev/null
ENTRY="## v$VERSION - $(date +%Y-%m-%d)\n\n$CHANGES\n"
if [[ -f CHANGELOG.md ]]; then
  { head -n 2 CHANGELOG.md; printf "$ENTRY\n"; tail -n +3 CHANGELOG.md; } > CHANGELOG.tmp && mv CHANGELOG.tmp CHANGELOG.md
else
  printf "# Changelog\n\n$ENTRY\n" > CHANGELOG.md
fi
bash scripts/check-release.sh
git add package.json package-lock.json CHANGELOG.md
git commit -q -m "chore: prepare release v$VERSION"
git push "$REMOTE" dev
echo
echo "dev is ready for v$VERSION. Now on GitHub: open a pull request dev -> master titled 'Release v$VERSION' and choose SQUASH AND MERGE."
