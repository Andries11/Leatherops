# Dev helper scripts

Small bash scripts for steps that are repeated on every ticket. They print short output, use only the GitHub REST API, and keep the rules in `CLAUDE.md`: PRs always target `dev`, nothing is pushed or merged to `master`/`main`/`dev`, no force-push, no tags, and there is deliberately **no merge script** (the owner merges).

| Script | Does | Example |
|---|---|---|
| `scripts/dev/new-ticket.sh` | Logs an issue (REST) with exactly one owner label, `claude` (default) or `user`. Prints `#N url`. | `scripts/dev/new-ticket.sh "Fix X" body.md` |
| `scripts/dev/open-pr.sh` | Pushes the current branch, opens the PR into `dev`, appends `Closes #N` and the footer if missing, switches the ticket label `claude` -> `user`. Refuses on `master`/`main`/`dev` or with uncommitted changes. | `scripts/dev/open-pr.sh 62 "Title" body.md` |
| `scripts/dev/pr-status.sh` | One line per PR from GitHub: state, mergeable state, each check's result. Default: all open PRs into `dev`. | `scripts/dev/pr-status.sh 54 47` |
| `scripts/dev/sync-branch.sh` | Merges `origin/dev` into the current branch; on conflict lists the files and blocks. Refuses on `master`/`main`/`dev`. | `scripts/dev/sync-branch.sh` |
| `scripts/dev/sync-after-release.sh` | After a release is merged: branch `<ticket#>-sync-master-into-dev` from `dev` that keeps dev's code and takes only the version, `CHANGELOG.md` and `.release-base` from `master`. It does NOT put master's history into dev (squash-only merges cannot, see #127). Then use `open-pr.sh`. | `scripts/dev/sync-after-release.sh 93` |
| `scripts/dev/review-rounds.sh` | Counts, from GitHub, how many times Butcher (the assistant) has replied on a PR and says whether another reply is allowed (limit 3). Exit 3 = limit reached: do not reply, tell the owner. Used to stop reviewer/assistant loops (#145). | `scripts/dev/review-rounds.sh 144` |
| `scripts/dev/check-all.sh` | typecheck, unit tests, `npm audit`, action pins, build, real-app e2e; one line per step, tail of any failure. `--no-e2e` skips the e2e. | `scripts/dev/check-all.sh --no-e2e` |

Tested by `tests/devScripts.test.ts` (static rules). Not covered by CI: the scripts' live GitHub calls and the e2e step on Windows.

**Reading a diagnostics file (#99):** `npm run logs:summary -- <file>` (`scripts/dev/log-summary.mjs`) prints a short report from a file saved with Settings > Diagnostics (or a raw `app.log`): errors grouped with counts and the actions just before them, crash notes, slow calls and the last session's final events. Tested by `tests/logSummary.test.ts`.

**Smoke test of a published installer (#48, UNTESTED until it has run once):** Actions tab > "Smoke test of a published installer" > Run workflow (`.github/workflows/smoke-installer.yml`). On a fresh Windows runner it downloads a published release (latest, or the tag you type), installs it silently (`/S /D=<folder>`), runs `npm run smoke -- --exe <installed app>` (and the upgrade scenario if you give an older tag), prints the report in the log and keeps `report.md`, `run.jsonl` and screenshots as an artifact. It only reads releases (a plain public download, no token). Assumptions to confirm on the first run: the NSIS silent switches, the installed file name `Quote.ED.exe` (`Leather Quoting System.exe` for releases up to v0.4.0), and two installs side by side for the upgrade check.
