#!/usr/bin/env bash
# Release tags are read from GitHub (git ls-remote), NEVER from the local clone: a local-only or stale tag must not change what counts as "released" (#37).
# Source this file:  . "$(dirname "$0")/lib/remote-tags.sh"

# Prints the newest released version (major.minor.patch, no "v") or nothing if GitHub has no release tags.
# Returns non-zero (and says "unverified") if GitHub cannot be reached; it never falls back to local tags.
latest_release_version() {
  local remote="${1:-origin}" refs
  if ! refs="$(git ls-remote --tags "$remote" 'refs/tags/v*' 2>/dev/null)"; then
    echo "Cannot read the release tags from GitHub ('$remote'): unverified. Check the network and try again." >&2
    return 1
  fi
  printf '%s\n' "$refs" | awk '{print $2}' | sed -e 's#^refs/tags/##' -e 's/\^{}$//' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sed 's/^v//' | sort -V | tail -1 || true
}

# Succeeds if tag "v<version>" exists on GitHub. Returns 2 (with a message) if GitHub cannot be reached.
remote_tag_exists() {
  local remote="$1" version="$2" out
  if ! out="$(git ls-remote --tags "$remote" "refs/tags/v$version" 2>/dev/null)"; then
    echo "Cannot read the release tags from GitHub ('$remote'): unverified. Check the network and try again." >&2
    return 2
  fi
  [[ -n "$out" ]]
}
