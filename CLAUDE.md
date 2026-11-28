# Rules for AI assistants working in this repo

- **Never push to `master`, `main` or `dev` directly.** `master` is the stable, versioned snapshot; `dev` is the reviewed integration branch.
  (Only the very first setup session was allowed to push straight to `dev`; that exemption is over.)
- **Every change = its own branch + pull request into `dev`, which you NEVER merge.** The owner reviews and merges.
  1. `git fetch origin && git checkout -b <type>/<short-description> origin/dev` — name the branch after the main change,
     lowercase, hyphenated: `feat/...` new feature, `fix/...` bug fix, `chore/...` tooling/deps/docs, `refactor/...`, `test/...`.
     e.g. `feat/quote-pdf-footer`, `fix/discount-rounding`, `chore/update-electron`. One main change per branch.
  2. Commit, run `npm run typecheck && npm test`, `git push -u origin <branch>`.
  3. Open a PR with base `dev` (never `master`). Title = the change; body = what/why/how it was tested. Do not merge, auto-merge, or approve it.
     If PRs cannot be created from the session, give the owner the branch name and the GitHub compare link instead.
  4. Further changes requested in review go on the same branch as new commits. Do not rewrite pushed history.
- **Never force-push, rewrite history, or delete tags/branches** on `master` or `dev`.
- **Releases happen only when the owner asks**, and only the documented way: `scripts/prepare-release.sh X.Y.Z` on `dev`, then the owner squash-merges the
  `dev` -> `master` pull request. Never create release tags or edit `master` by hand. See `docs/BRANCHING.md`.
- Rolling back a bad version: the *Rollback a version* workflow (or `scripts/rollback.sh`). Never rewrite history to remove a version.
- Before pushing to `dev`: `npm run typecheck && npm test`. CI re-runs everything on Windows, including `npm audit`.
- **Security matters**: this app holds customer and banking data. Keep dependencies current with zero `npm audit` findings,
  use the latest Node LTS, and never add telemetry, network calls, or secrets.
- Architecture rules are in `README.md` and `docs/DECISIONS.md`: no VAT/tax anywhere, no login, money is decimal strings, SQL only in `src/repositories`.
