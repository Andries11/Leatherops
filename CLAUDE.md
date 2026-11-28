# Rules for AI assistants working in this repo

- **Never push to `master` or `main`.** `master` is the stable, versioned snapshot. Push all work to `dev` (or a branch off `dev`).
- **Never force-push, rewrite history, or delete tags/branches** on `master` or `dev`.
- **Releases happen only when the owner asks**, and only the documented way: `scripts/prepare-release.sh X.Y.Z` on `dev`, then the owner squash-merges the
  `dev` -> `master` pull request. Never create release tags or edit `master` by hand. See `docs/BRANCHING.md`.
- Rolling back a bad version: the *Rollback a version* workflow (or `scripts/rollback.sh`). Never rewrite history to remove a version.
- Before pushing to `dev`: `npm run typecheck && npm test`. CI re-runs everything on Windows, including `npm audit`.
- **Security matters**: this app holds customer and banking data. Keep dependencies current with zero `npm audit` findings,
  use the latest Node LTS, and never add telemetry, network calls, or secrets.
- Architecture rules are in `README.md` and `docs/DECISIONS.md`: no VAT/tax anywhere, no login, money is decimal strings, SQL only in `src/repositories`.
