# Rules for AI assistants working in this repo

- **Never push to `master`.** It is the stable, versioned snapshot. Push all work to `dev` (or a branch off `dev`).
- **Never force-push, rewrite history, or delete tags** on `master` or `dev`.
- **Only promote when the owner explicitly asks**, and only with `scripts/promote.sh <version>`.
  Never hand-edit `master`, never merge `dev` into `master` any other way.
- Rolling back a bad version: `scripts/rollback.sh <bad> <new>`. See `docs/BRANCHING.md`.
- Before pushing to `dev`: `npm run typecheck && npm test`. CI re-runs everything on Windows.
- Architecture rules are in `README.md` and `docs/DECISIONS.md`. In particular: no VAT/tax anywhere, no login,
  money is decimal strings, SQL only in `src/repositories`.
