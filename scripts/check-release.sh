#!/usr/bin/env bash
# Guard used by CI on pull requests to master, and by prepare-release.sh.
# Passes only if package.json has a version NEWER than the latest release tag and CHANGELOG.md has an entry for it.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib/remote-tags.sh"
REMOTE="${REMOTE:-origin}"
VERSION="$(node -p "require('./package.json').version")"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "package.json version '$VERSION' is not major.minor.patch"; exit 1; }
LAST="$(latest_release_version "$REMOTE")" || exit 1   # from GitHub, never the local tags (#37)
if [[ -n "$LAST" ]]; then
  [[ "$VERSION" != "$LAST" && "$(printf '%s\n%s\n' "$LAST" "$VERSION" | sort -V | tail -1)" == "$VERSION" ]] || { echo "Version $VERSION is not newer than the latest release v$LAST. Run scripts/prepare-release.sh."; exit 1; }
fi
# The latest release tag must point at a commit that is on master (#124): a tag NAME alone proves nothing. Fail closed when it cannot be checked.
if [[ -n "$LAST" ]]; then
  TAG_COMMIT="$(git ls-remote --tags "$REMOTE" "refs/tags/v$LAST" "refs/tags/v$LAST^{}" | awk 'END{print $1}')"
  if [[ -z "$TAG_COMMIT" ]] || ! git cat-file -e "$TAG_COMMIT^{commit}" 2>/dev/null || ! git rev-parse --verify -q "$REMOTE/master" >/dev/null; then
    echo "Cannot check that release tag v$LAST points at a commit on master (its commit or $REMOTE/master is not in this clone): unverified. Fetch the full history and try again."; exit 1
  fi
  git merge-base --is-ancestor "$TAG_COMMIT" "$REMOTE/master" || { echo "The latest release tag v$LAST points at $TAG_COMMIT, which is not on master. Fix or remove that tag before releasing."; exit 1; }
fi
grep -q "^## v$VERSION " CHANGELOG.md 2>/dev/null || { echo "CHANGELOG.md has no entry for v$VERSION. Run scripts/prepare-release.sh."; exit 1; }
PREVIOUS="${LAST:+v$LAST}"
echo "Release check OK: v$VERSION (previous: ${PREVIOUS:-none})"
