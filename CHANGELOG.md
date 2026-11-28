# Changelog

## v0.4.0 - 2026-11-28

- Safe restore and UI security guard tests (builds on the PR #61 conflict fix) (#82)
- Fix the real findings from the PR #61 review (update-check timeout, extra tests) (#77)
- Friendlier what's-new text for people who use the app (#74)
- Keep a half-filled quote while visiting other screens (#67)
- Mandatory customer and production time to issue; PDF needs a customer (subject stays optional) (#66)
- Split the monolithic e2e file into one file per feature (#73)
- Release scripts read GitHub's tags, never the local clone (#72)
- Quotes list shows the customer for draft quotes (#65)
- Backups are one file with a descriptive local-time name (#68)
- Refuse a database saved by a newer app version (#69)
- Database change policy with migration test harness and guard tests (#70)
- Draft keeps its customer when the customer is inactive (#64)
- Dev helper scripts for repeated steps (#63)
- Smoke-test module: 14 Playwright scenarios with logs written to be read (#47)
- Quote line unit dropdown with "Add unit…", "Price per unit" (#54)
- Demo data: script that builds a sample database (#57)
- Show the app version in the window title bar (#60)
- Items: dustbin remove button and "Price" label (#50)
- Add verification rules: ask the source of truth, mark the untested, correct errors everywhere (#39)
- Cap CLAUDE.md at 200 lines with a failing test and an early warning (#44)

## v0.3.0 - 2026-11-28

- Auto-update from public GitHub Releases, with a what's-new notice (#32)
- Fix the Release workflow: create the tag through the Release API, not git push (#35)

## v0.2.0 - 2026-11-28

- Release flow without direct pushes to protected branches (#22)
- Split the PDF totals sweep into ranges so it stays under 5 s on Windows (#26)
- Record data-at-rest decision: no encryption by design (#20)
- Document claude/user ticket labels (#18)
- Validate IPC senders and allowlist service methods (#10)
- Test PDF layout against spec 6.3 (overlap, clipping, repeated header, totals together) (#12)
- Pin GitHub Actions to commit SHAs and use a read-only CI token (#11)
- docs: testing rules, tests must trace to requirements
- docs: tickets for every change; branches prefixed with issue number
- docs: one branch + PR per change into dev; assistants never merge
- chore: PR-based versioned releases, Node 26, zero known vulnerabilities
- chore: add master/dev branching workflow, promote and rollback scripts

