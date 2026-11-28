# File structure and merge conflicts

Large files that every change edits are what cause merge conflicts (ticket #71). The rule: **one concern per file; a new feature adds a new file instead of editing a shared one.**

## End-to-end tests (`tests/e2e/`)
- `e2e.mjs` only runs the steps; it contains none.
- `lib/harness.mjs` holds the shared helpers (`t.win`, `t.app`, `t.step`, `t.shot`, `t.stubSave`, ...).
- `tests/e2e/steps/launch1|launch2|launch3/NN-feature.mjs`: one file per feature, run in filename order inside one app launch (launch 2 and 3 restart the app, to check persistence and the "what's new" window).
- **To test a new feature, add a new file** with a number between its neighbours (`07-` ... `08-`). Do not append to an existing file. `tests/structure.test.ts` fails if `e2e.mjs` gets steps again or a step file passes 250 lines.

## Other areas (planned in #71, done in separate PRs)
- `src/ui/js/views/QuoteBuilderView.ts` split into small classes (item rows, unit select, customer field, unsaved-quote memory, totals).
- `tests/releaseFlow.test.ts` and `tests/pdfLayout.test.ts` split by requirement.

Rule of thumb: if a file is edited by most pull requests, or passes ~250 lines, split it by responsibility.
