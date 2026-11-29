# Changelog

## v0.5.0 - 2026-11-29

**What's new for you**

- The app is now called **Quote.ED**, with the new ED Leather Art icon.
- **Backup and restore now ask you inside the app first.** Restoring says plainly that ALL your current data will be replaced, and Windows still asks once more. Cancel is always the safe answer.
- **Restoring a backup is safer.** The app checks the backup, keeps and checks a safety copy of your current data, always tries to reopen your data if anything goes wrong, and refuses files that are not Quote.ED data.
- There is a new **Help** entry in the sidebar. It opens the user guides (English and Afrikaans) and shows which version you are using.
- **Settings > Diagnostics** keeps a small activity and error log on your computer (it holds no customer details), lets you save one file to send to your developer, and shows how much disk your data, logs and backups use, with a warning if something gets very large. If the app did not close properly last time, it tells you.
- The "Updated to version..." window now lists every version you missed, and it scrolls when the list is long.
- Switching automatic updates off now also discards an update that was being downloaded.
- Preview PDFs no longer pile up in the temporary folder, and customer names are kept out of the log files.
- The user guide has new pages for Help and Diagnostics, and a clearer Backup and restore page.
- After an update, wait a few seconds before opening the app again.

**Technical changes**

- Help screen in the sidebar with both user guides, shipped in the installer (#172)
- Bloat watch: size budgets in CI, disk use on the Diagnostics screen, log growth test (#169)
- Backup and restore: ask in the app first, keep the Windows dialogs as the second safeguard (#168)
- Add checkAuthors to the heavy test list so dev CI is green again (#167)
- Mask known customer names in all log text (#159)
- Run the heavy script tests in their own pool so they stop starving the fast tests (#164)
- Add scripts/dev/check-authors.sh: who created every issue, PR and comment (#163)
- Doc comments for src/main and src/infra, enforced by the test; tidy ipcArgs (#153)
- Docs: reviews are one-way; remove the reply round counter (#157)
- Clear preview PDFs from the temp folder at start and quit (#152)
- Release scripts: commit subjects are data, not a printf format (#151)
- Diagnostics log privacy audit: mask paths and banking values, base names only (#132)
- Reviewer guide for a new reviewer, and how the assistant answers (#144)
- Reviewer/assistant loop guard: round counter script and written rules (#146)
- Updates: fix progress without an accepted update, add state-transition tests (#133)
- What's new: tests for missed releases, and the list scrolls inside the window (#142)
- Restore: check the safety copy first, stage the put-back, always try to reopen (#131)
- Release gate: the latest tag must point at a commit on master (#134)
- IPC: refuse every non-allowlisted name on every service, tested generically (#135)
- IPC: an argument rule for every allowlisted method (#136)
- Tests for legacy database variants and the written rule for application_id (#137)
- Crash marker: hard-kill test with a real second process, false-positive window documented (#138)
- Document why the rollback script keeps master's bookkeeping files (#139)
- Updates: events after switch-off cannot change the status; event-level tests (#140)
- Stop tracking generated smoke-test results (#129)
- Correct the sync script's claims: squash-only merges cannot carry master's history into dev (#130)
- Sync dev with master so PR #113 stops conflicting (#115)
- Central argument checks before any service method runs (#104)
- Record the owner decisions on quote-to-invoice and the update shortcut (#109)
- Database identity mark (application_id) so foreign files are recognised (#108)
- Updates: warn on a damaged preferences file; switching off discards a pending download (#107)
- Release scripts: stop on a non-conflict revert failure, clean up on Ctrl-C (#106)
- Use the supplied ED Leather Art icon for the app and installer (#105)
- Rename the app to Quote.ED, keeping existing data where it is (#112)
- Manual workflow: smoke-test a published installer on a fresh Windows runner (#110)
- User guide: page on sending the diagnostics file (EN + AF) (#103)
- Split the release-script and PDF-layout tests by requirement (#102)
- Tell the user when the last run did not close properly (#101)
- Add npm run logs:summary to digest a diagnostics file (#100)
- Add script to sync dev with master after a release (#96)
- Local diagnostics log: redaction, rotation, breadcrumbs, viewer and export (#98)
- Sync dev with master after v0.4.0 (#94)
- Split the quote builder into small documented classes (#92)
- Dashboard: separate Accepted (not started) and In production tiles (#91)
- User guide in English and Afrikaans with numbered callouts on every page (#90)

## v0.4.0 - 2026-11-28

**What's new for you**

- When you add items to a quote you can now pick the unit (each, pair, hour and so on) from a list, and add your own with "Add unit...". The price column now says "Price per unit".
- The red dustbin button removes an item. It is hidden when there is only one item, so you cannot remove the last one by mistake.
- If you are in the middle of a quote and look at another screen, such as the product list, your quote is still there when you come back.
- A draft quote keeps its customer, even if that customer was made inactive later, and the Quotes list now shows the customer on drafts too.
- Before a quote can be issued you must fill in the customer, the expected production time and its unit. A quote also needs a customer before you can preview or save its PDF. The subject stays optional.
- Each backup is now a single file, and its name shows the date and time, for example LeatherQuoting-backup-2026-11-28_21-47.sqlite.
- Restoring a backup is now safer: the app first checks that it can open the backup, and if anything goes wrong it puts your previous information back.
- The app now refuses to open data that was saved by a newer version, instead of risking your information.
- If the internet is slow or stuck, the update check now gives up after a minute instead of waiting forever.
- The window title shows the version of the app.
- This "what's new" window is easier to read.

**Technical changes**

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

