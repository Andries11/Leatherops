# Rules for AI assistants working in this repo

- **Never push to `master`, `main` or `dev` directly.** `master` is the stable, versioned snapshot; `dev` is the reviewed integration branch.
  (Only the very first setup session was allowed to push straight to `dev`; that exemption is over.)
- **Every change has a GitHub issue (ticket), its own branch, and a pull request into `dev` which you NEVER merge.** The owner reviews and merges.
  1. **Ticket first.** Work only on an existing issue the owner points you to. If you find a bug, gap, risk, or follow-up while working,
     **log it as a new GitHub issue** (title = the problem; body = what you saw, where (file/line), why it matters, suggested fix) and carry on
     with your task. Do not silently fix unrelated things; the owner tracks the issues and asks you to action them. If the owner asks for work
     that has no issue, create one first.
     Issues must be created with the REST API (`gh issue create` uses GraphQL and is blocked):
     `gh api repos/Andries11/Leatherops/issues -f title='...' -f body='...'`
  2. **Branch = ticket number + the main change**, lowercase, hyphenated, cut from `dev`:
     `git fetch origin && git checkout -b <issue#>-<short-description> origin/dev`, e.g. `12-fix-discount-rounding`, `15-feat-quote-pdf-footer`,
     `18-chore-update-electron`. One main change per branch.
  3. Commit (mention `#<issue>` in the message), run `npm run typecheck && npm test`, `git push -u origin <branch>`.
  4. **Open a PR with base `dev`** (never `master`): `gh api repos/Andries11/Leatherops/pulls -f title='...' -f head='<branch>' -f base='dev' -f body='...'`.
     Title = the change. Body = what/why/how tested, ending with `Closes #<issue>`. Do not merge, auto-merge, or approve it.
  5. Changes requested in review go on the same branch as new commits. Do not rewrite pushed history.
- **Never force-push, rewrite history, or delete tags/branches** on `master` or `dev`.
- **Releases happen only when the owner asks**, and only the documented way: `scripts/prepare-release.sh X.Y.Z` on `dev`, then the owner squash-merges the
  `dev` -> `master` pull request. Never create release tags or edit `master` by hand. See `docs/BRANCHING.md`.
- Rolling back a bad version: the *Rollback a version* workflow (or `scripts/rollback.sh`). Never rewrite history to remove a version.
- Before pushing to `dev`: `npm run typecheck && npm test`. CI re-runs everything on Windows, including `npm audit`.
- **Security matters**: this app holds customer and banking data. Keep dependencies current with zero `npm audit` findings,
  use the latest Node LTS, and never add telemetry, network calls, or secrets.
- Architecture rules are in `README.md` and `docs/DECISIONS.md`: no VAT/tax anywhere, no login, money is decimal strings, SQL only in `src/repositories`.
