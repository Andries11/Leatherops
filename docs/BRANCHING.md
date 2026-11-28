# Branching and versioning

```
dev      o--o--o--o--o--o--o--o        all day-to-day work lands here (many small commits)
                \        \
master   o-------R1-------R2           ONE commit per released version, each tagged v0.1.0, v0.2.0, ...
```

- **`master`** is the last known-good snapshot. Nothing is committed to it directly.
- **`dev`** is where work happens. It is safe to break. CI runs on every push and builds an installer you can download from the run's *Artifacts*.
- **A release** takes the whole of `dev`, squashes it into **one commit on `master`**, tags it `vX.Y.Z`, and pushes. The tag makes GitHub Actions
  build the Windows installer and attach it to a GitHub Release. `CHANGELOG.md` lists what each version contains.

Versions are numbered `major.minor.patch`: patch = fixes, minor = new features, major = breaking changes (e.g. a database change old backups cannot read).

## Releasing (promote dev to master)

From a clean, up-to-date `dev`:

```bash
scripts/promote.sh 0.2.0
```

It runs type-check and tests, bumps `package.json`, writes the changelog, makes the single commit on `master`, tags it, pushes `master`, the tag and `dev`,
then links `master` back into `dev` so histories stay connected. It refuses to run if: you are not on `dev`, the tree is dirty, `dev` is not pushed, the version is not newer than
the last tag, or there is nothing new to release.

## Finding which version broke something

Every version on `master` is exactly one commit, so a normal bisect finds the version directly:

```bash
git checkout master
git bisect start
git bisect bad                 # the current, broken version
git bisect good v0.2.0         # the last version you know worked
# git checks out a version in the middle; test it, then run `git bisect good` or `git bisect bad`.
# Automated: git bisect run npm test
git bisect reset
```

The answer is a version tag (for example "v0.4.0 introduced it"). `git show v0.4.0` shows everything that version changed and `CHANGELOG.md` says why.

## Getting back to a stable version

**Look at or run an old version without changing anything:**

```bash
git checkout v0.3.0            # then `npm ci && npm start`; `git checkout master` to come back
```
(or download that version's installer from its GitHub Release).

**Remove just the bad version and keep later good ones**, published as a new version:

```bash
scripts/rollback.sh 0.4.0 0.4.1      # revert v0.4.0's single commit, release the result as v0.4.1
```
If later versions changed the same source files, the revert may conflict. The script then stops and leaves `master` untouched; resolve it by hand on a branch off `master` and promote that.

**Nothing is ever deleted**: history and tags stay, so you can always return to any version.

## Safety nets
- `master` is protected on GitHub: no force-pushes and no deletion.
- `dev` pushes cannot affect `master` or released installers.
- Releases are small, atomic, tagged and individually installable, which is what makes bisecting and reverting reliable.
