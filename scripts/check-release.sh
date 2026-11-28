#!/usr/bin/env bash
# Guard used by CI on pull requests to master, and by prepare-release.sh.
# Passes only if package.json has a version NEWER than the latest release tag and CHANGELOG.md has an entry for it.
set -euo pipefail
VERSION="$(node -p "require('./package.json').version")"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "package.json version '$VERSION' is not major.minor.patch"; exit 1; }
LAST="$(git tag -l 'v*' | sed 's/^v//' | sort -V | tail -1)"
if [[ -n "$LAST" ]]; then
  [[ "$VERSION" != "$LAST" && "$(printf '%s\n%s\n' "$LAST" "$VERSION" | sort -V | tail -1)" == "$VERSION" ]] || { echo "Version $VERSION is not newer than the latest release v$LAST. Run scripts/prepare-release.sh."; exit 1; }
fi
grep -q "^## v$VERSION " CHANGELOG.md 2>/dev/null || { echo "CHANGELOG.md has no entry for v$VERSION. Run scripts/prepare-release.sh."; exit 1; }
PREVIOUS="${LAST:+v$LAST}"
echo "Release check OK: v$VERSION (previous: ${PREVIOUS:-none})"
