#!/usr/bin/env bash
# Stops endless reviewer/assistant back-and-forth (ticket #145). Counts how many times Butcher (the assistant) has already replied on a pull request,
# from GitHub itself (never from memory), and says whether another reply is allowed.
# Usage: scripts/dev/review-rounds.sh <pr-number> [limit]        limit defaults to 3
# Every reply Butcher posts ends with:  "— Butcher (reply N of 3)"   (N = the number printed here as "next reply").
# Exit 0: a reply is allowed.  Exit 3: the limit is reached, do NOT reply, tell the owner.  Exit 1: bad input or GitHub unreachable.
set -euo pipefail
pr="${1:-}"; limit="${2:-3}"
[[ "$pr" =~ ^[0-9]+$ && "$limit" =~ ^[0-9]+$ ]] || { echo "Usage: $0 <pr-number> [limit]" >&2; exit 1; }
repo="Andries11/Leatherops"
bodies="$( { gh api --paginate "repos/$repo/issues/$pr/comments" --jq '.[].body'
             gh api --paginate "repos/$repo/pulls/$pr/comments" --jq '.[].body'
             gh api --paginate "repos/$repo/pulls/$pr/reviews" --jq '.[].body'; } )" || { echo "Cannot read PR #$pr from GitHub: unverified. Do not reply." >&2; exit 1; }
count="$(printf '%s\n' "$bodies" | grep -c 'Butcher (reply [0-9]* of' || true)"
if (( count >= limit )); then
  echo "PR #$pr: Butcher has already replied $count time(s) (limit $limit). LIMIT REACHED: do not reply again. Tell the owner what is still open."
  exit 3
fi
echo "PR #$pr: Butcher has replied $count time(s) (limit $limit). Next reply is $((count + 1)) of $limit: end it with \"— Butcher (reply $((count + 1)) of $limit)\"."
