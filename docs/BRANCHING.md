# Branching and versioning

```
12-feat-x \--o--o--/  15-fix-y \--o--/   each ticket: its own branch, PR into dev (reviewed, merged by the owner)
dev      o--o----------o--o------o--S--o--o--o--S   integration branch (the PRs land here)
                \        ^  \        ^
master   o-------R1------+---R2------+        ONE commit per released version, tagged v0.2.0, v0.3.0, ...
                         S = "sync" merge made automatically so the next release stays conflict-free
```

- **`master`** = the last known-good snapshot. Nothing is committed to it directly, only squash-merged releases.
- **`dev`** = the reviewed integration branch. Changes reach it only through pull requests. CI runs on every push and produces a downloadable installer.
- **Tickets** = every change starts as a GitHub issue. Problems found along the way are logged as new issues, not fixed silently; the owner decides what to action.
  Each open ticket is labelled **`user`** (the owner must decide, review, merge or do something only a person can) or **`claude`** (the assistant can do it when asked), so a filter on the label shows whose turn it is.
- **Feature branches** = one per ticket, cut from `dev`, named `<issue#>-<main-change>` (e.g. `12-fix-discount-rounding`). Each gets a PR into `dev` (`Closes #12`) that
  the owner reviews and merges, so every change is tracked, reviewable and revertable on its own.
- **Every released version is exactly one commit on `master`**, tagged `vX.Y.Z`, with its own installer on the GitHub Releases page
  and its own entry in `CHANGELOG.md`.

Version numbers: **patch** = fix (0.2.1), **minor** = new feature (0.3.0), **major** = breaking change (1.0.0), for example a database change that old backups cannot read.

## Day-to-day change flow

```bash
git fetch origin && git checkout -b 12-fix-discount-rounding origin/dev  # issue number + the change
# ...work, commit...
npm run typecheck && npm test
git push -u origin 12-fix-discount-rounding                              # then open a PR with base = dev, body ends 'Closes #12'
```
The PR runs the full CI (type-check, audit, tests, e2e on Windows). The owner reviews and merges it into `dev`. AI assistants never merge PRs (see `CLAUDE.md`).
Closing the PR closes the issue, so the closed-issue list is a readable history of what changed and why.

## Releasing (needs only a browser and the Actions tab)

1. On `dev` (after your PRs are merged), run (in a Codespace, or ask Claude to run it):
   ```bash
   scripts/prepare-release.sh 0.2.0
   ```
   It runs type-check and tests, bumps `package.json`, writes the `CHANGELOG.md` entry from the commits since the last release, and pushes `dev`.
2. On GitHub open a **pull request `dev` → `master`** titled `Release v0.2.0` and choose **Squash and merge**.
   (The `release-gate` CI check refuses the PR if the version was not bumped or the changelog entry is missing.)
3. That is all. The **Release** workflow tags the commit `v0.2.0`, builds the Windows installer, publishes the GitHub Release, and syncs `master` back into `dev`.

## Finding which version broke something

Each version is a single commit, so a normal bisect lands on a version directly:

```bash
git checkout master
git bisect start
git bisect bad                 # the broken version you have now
git bisect good v0.2.0         # the last version you know worked
# test the version git checks out, answer `git bisect good` / `git bisect bad` until it names the culprit
# automated: git bisect run npm test
git bisect reset
```
The result is a version ("v0.4.0 introduced it"): `git show v0.4.0` shows everything it changed, `CHANGELOG.md` says why.
You can also just install each version's `.exe` from the Releases page and try them in order. No tooling needed.

## Getting back to a stable version

**Just run an old version (nothing changes):** download its installer from GitHub Releases, or `git checkout v0.3.0` then `npm ci && npm start`.

**Remove only the bad version, keep later good ones:** Actions tab → **Rollback a version** → Run workflow, with `bad_version` (e.g. `0.4.0`) and `new_version` (e.g. `0.4.1`).
It reverts that one commit on `master`, publishes the result as a new version with an installer, and merges it into `dev`.
If later versions changed the same code, a clean revert may be impossible: the workflow stops and leaves `master` untouched. Then fix it forward on `dev` and release again.

History and tags are never deleted, so you can always go back to any version.

## One-time GitHub settings (cannot be set from code)

Repo → **Settings**:
1. **Branches** → default branch → `master` (then delete the old `main`).
2. **General → Pull Requests** → untick *Allow merge commits* and *Allow rebase merging*, keep only **Allow squash merging**. This guarantees one commit per version.
3. **Branches → Add branch ruleset** for `master`: *Restrict deletions*, *Block force pushes*, *Require a pull request before merging*, and
   *Require status checks* → `verify` and `release-gate`. Add the GitHub Actions app to the bypass list so the Rollback workflow can push.
4. **Settings → Code security**: turn on *Dependabot alerts*, *Dependabot security updates* and *Secret scanning*.

## Security and updates
- Runtime is **Node 26 (LTS)** (`.nvmrc`, `engines`, CI). The packaged app uses Electron's own bundled Node/Chromium: keep `electron` current.
- CI runs `npm audit` and fails on any known vulnerability. Dependabot opens weekly update PRs against `dev`.
- `overrides` in `package.json` pin `minimatch` to a patched version inside electron-builder's tooling; remove the overrides once electron-builder ships the fix itself.
