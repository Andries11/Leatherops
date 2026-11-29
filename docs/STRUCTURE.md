# File structure and merge conflicts

Large files that every change edits are what cause merge conflicts (ticket #71). The rule: **one concern per file; a new feature adds a new file instead of editing a shared one.**

## End-to-end tests (`tests/e2e/`)
- `e2e.mjs` only runs the steps; it contains none.
- `lib/harness.mjs` holds the shared helpers (`t.win`, `t.app`, `t.step`, `t.shot`, `t.stubSave`, ...).
- `tests/e2e/steps/launch1|launch2|launch3/NN-feature.mjs`: one file per feature, run in filename order inside one app launch (launch 2 and 3 restart the app, to check persistence and the "what's new" window).
- **To test a new feature, add a new file** with a number between its neighbours (`07-` ... `08-`). Do not append to an existing file. `tests/structure.test.ts` fails if `e2e.mjs` gets steps again or a step file passes 250 lines.

## The quote builder (`src/ui/js/views/`)
`QuoteBuilderView.ts` only builds the page and runs the buttons. The pieces live in `quote-builder/`, one class per file: `CustomerField` (customer dropdown and the "+ New" dialog), `ItemRows` (the item lines), `UnitDropdowns` (the unit lists and "Add unit..."), `TotalsPanel` (the totals box). Every class and method has a doc comment with its purpose, `@param` for inputs and `@returns` for outputs (`tests/docComments.test.ts`), and no file may pass 250 lines.

## Still to do under #71 (separate PRs)
- `tests/releaseWorkflow.test.ts, releaseScriptFiles.test.ts, releasePrepare.test.ts, releaseRollback.test.ts, releaseTags.test.ts (shared helpers in releaseFlowHelpers.ts)` and `tests/pdfLayoutPage.test.ts, pdfLayoutTables.test.ts (shared pdfLayoutFixtures.ts)` split by requirement.

Rule of thumb: if a file is edited by most pull requests, or passes ~250 lines, split it by responsibility.
