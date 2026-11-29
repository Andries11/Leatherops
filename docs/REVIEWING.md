# How this project reviews (for a reviewer who is new here)

Welcome. This page is short on purpose. It tells you what we ask a reviewer to look at, which rules the project already decided, and which things look odd but are on purpose. If something you find is not covered here, say it: that is what a fresh pair of eyes is for.

## Your job
Check **standards and code issues** in what has been built: bugs, unclear or unsafe code, missing or weak tests, security slips, misleading comments or docs. You are not asked to redesign the app or to make the code fit another style. When the code and a rule disagree, the rule (or the owner) decides, not the other way round.

## How to give feedback
- Comment on the pull request and sign it **Frenchie**. One point per comment, with the file and line, what you saw, why it matters, and a suggestion if you have one.
- The assistant (**Butcher**) answers every comment. A real problem becomes a ticket and a fix in its own pull request. If a suggestion goes against a project rule, Butcher says which rule and where it is written, so you do not have to know it in advance. If it is only a difference of taste, Butcher says so and does not call it a violation.
- Nobody merges on a review alone. The owner reviews and merges. `dev` is the integration branch; `master` only gets release commits.

## Avoiding endless back-and-forth (ticket #145)
Reviews here are bounded on purpose, so a PR cannot loop forever between a reviewer and the assistant:
- **At most 3 replies from Butcher per PR.** Butcher counts them from GitHub (`scripts/dev/review-rounds.sh`) before each reply and ends every reply with `— Butcher (reply N of 3)`. After reply 3 Butcher stops and tells the owner what is still open; the owner decides.
- **Butcher only answers comments signed "Frenchie".** It never answers its own comments, comments from anyone else, check results, or a plain "thanks" or "ok" (a comment with no new point).
- **One point per comment, and say each point once.** Repeating a point Butcher already answered does not start a new round: raise it with the owner instead. A new point on a new line of code is fine.
- **Fixes for a comment go on the same PR branch** as new commits. A review comment never starts a new PR by itself. If a comment shows a bigger problem, Butcher logs a ticket and tells the owner; work on it starts only when the owner asks.
- **The owner is the tie-breaker.** If you and Butcher disagree after reply 3, the owner decides and that decision is final for the PR.
- A new push by Butcher answering your comment may get ONE follow-up review per push, not a fresh full review.

## The rules that are already decided (and where they are written)
| Rule | Why | Where |
|---|---|---|
| **No login, no cloud, no network calls**, except the optional update check against this project's public GitHub Releases (from `src/main/main.ts` through electron-updater). No telemetry, no tokens or secrets anywhere. | The app holds customer and banking data and must work offline on one PC. | `CLAUDE.md`, `docs/DECISIONS.md` |
| **No VAT or tax anywhere.** | The spec is VAT-free. | `README.md`, `docs/DECISIONS.md` |
| **Money and quantities are decimal strings** end to end, never floating point. | Exact amounts. | `docs/DECISIONS.md` |
| **Layers:** `domain` / `infra` / `repositories` / `services` / `pdf` / `main` / `ui`. Queries on business data live in `src/repositories`; `src/infra` talks to SQLite only for file-level work (migrations, pragmas, backup, integrity and identity checks). | Keeps rules testable and changes local. | `README.md`, `docs/DECISIONS.md` |
| **The screen can only call allowlisted service methods**, through the sender check and the argument rules (`src/main/ipcAllowlist.ts`, `ipcArgs.ts`, `SenderGuard.ts`). A new method needs an allowlist entry AND an argument rule. | The page is untrusted by design. | `tests/ipcSecurity.test.ts`, `tests/ipcArgRules.test.ts` |
| **Data at rest is not encrypted**, on purpose. Do not suggest encryption, passwords on backups or key management. | Staff must be able to find and use backups without technical steps; protection comes from the owner's backup server (owner decision, ticket #19). | `docs/DECISIONS.md` |
| **Database changes are additive first.** A released migration is never edited; every migration has a data-preservation test; old apps refuse newer data. | Updates, rollbacks and old backups must never lose data. | `docs/DATABASE-CHANGES.md`, `tests/migrationPolicy.test.ts` |
| **Tests trace to a requirement.** A test is never changed just to make the code pass, and the code is never changed just to make a test pass. Expected values come from the requirement, not from the code's output. A test is never weakened (looser check, skipped, bigger timeout). | A green run must mean something. | `CLAUDE.md` (Testing rules) |
| **Every class and method has a doc comment** with purpose, `@param` per input and `@returns` for the output. New and changed code follows it; `tests/docComments.test.ts` enforces it for the quote builder, `src/main` and `src/infra`, and is where other folders are added as they are covered. | Readable code for the next person. | `CLAUDE.md`, `docs/STRUCTURE.md` |
| **One concern per file; new end-to-end steps go in a NEW file** under `tests/e2e/steps/`. Files that pass about 250 lines get split. | Fewer merge conflicts. | `docs/STRUCTURE.md` |
| **Every change has a ticket, its own branch and a pull request into `dev`.** Only squash merges are allowed, so merge commits cannot carry history. No force-push, no history rewriting, no tags created by hand. | One reviewed change at a time; a traceable history. | `CLAUDE.md`, `docs/BRANCHING.md` |
| **Releases only the documented way** (`scripts/prepare-release.sh`, then the owner squash-merges). | Releases must not conflict or break the update path. | `docs/BRANCHING.md` |
| **`CLAUDE.md` stays under 200 lines.** | It is read in full every session. | `CLAUDE.md`, `tests/claudeMd.test.ts` |
| **Reports state only what was verified, from the source of truth** (GitHub for GitHub facts). Anything that never ran for real is marked **untested**. | Honest status. | `CLAUDE.md` (Verification rules) |

## Looks odd, but is on purpose (please do not "fix" these)
- The data folder is still called `Leather Quoting System` although the app is now **Quote.ED**: renaming it would make an existing install look empty (`src/main/appIdentity.ts`). Backups and diagnostics files keep the `LeatherQuoting-` prefix for the same reason.
- The release-script test files raise the test timeout to 120 s. This is an owner-approved exception (Windows is slow at starting processes); each file explains it at the top.
- Test comments sometimes say a test was **changed**, and why. That is required when a requirement changed.
- Several Windows-only paths (installer, shortcuts, save dialogs, the crash popup, the clean-machine smoke workflow) are marked **untested**: they cannot run in CI or on Linux.
- The installer is **unsigned** for now (ticket #1); no iOS or Mac version is planned.
- A running update download cannot be cancelled, only ignored (`docs/DECISIONS.md`, ticket #118).

## Where to look
`README.md` (stack and layers), `docs/DECISIONS.md`, `docs/STRUCTURE.md`, `docs/DATABASE-CHANGES.md`, `docs/BRANCHING.md`, `docs/DIAGNOSTICS.md` (what the log may contain), `docs/SMOKE-TESTS.md`, `docs/DEV-SCRIPTS.md`.
