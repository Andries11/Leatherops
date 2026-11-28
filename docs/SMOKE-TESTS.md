# Smoke tests

A quick check that the app still does its main jobs. There are **14 automated scenarios** (a program clicks through the real app) and a short list of
things only a person can check. Each automated run writes a report that is easy to read, and a log that Claude can read.

## The automated scenarios

| ID | What it checks |
|---|---|
| S01 | First launch opens on the Dashboard, no login, a version is shown, no "updated" notice on a fresh install |
| S02 | Business settings save, survive a restart, and a bad email is refused politely |
| S03 | Customers: create, search, edit, deactivate and bring back; an empty name is refused |
| S04 | Products and materials: create, keep a material recipe on a product; a negative price is refused |
| S05 | Quote: the product fills its defaults, 10 x R450 less 10% = R4,050.00, zero quantity is refused, issuing locks the quote |
| S06 | Quote to invoice: identical numbers, linked to the quote, no second conversion |
| S07 | Payments: partial, overpayment refused, then paid in full |
| S08 | PDFs: quote and invoice download as real documents with the right content and no VAT or tax wording |
| S09 | Backup and restore returns data to the backup; a damaged file is refused |
| S10 | Customer, quote and invoice all survive closing and reopening the app; search finds them |
| S11 | Updates section: version, switch on by default, a friendly status, never a technical error |
| S12 | After an update the "updated to version" window lists the changes, once |
| S13 | Hardening: the page cannot reach Node, internals, or outside hosts |
| S14 | Upgrade: data made by an older version is intact and usable in the new one (needs `--upgrade-from`) |

Each scenario starts the app on a **fresh, empty, temporary data folder**, so it never touches real business data.

## Only a person can check these
- The installer wizard itself and the Windows **SmartScreen** warning (the installer is unsigned).
- **Installing over an existing install** (S14 checks the data, not the installer).
- **Uninstalling**: does the data stay or go, and is the Start menu entry removed?
- Printing a PDF on a real printer; the look on a high-DPI or scaled display.
- A **real automatic update** arriving: it needs two published versions (for example 0.3.0 and 0.3.1).
- Antivirus or company-policy interference on a locked-down PC.

## Running it
You need Node 26 and the project (`npm ci`). Playwright drives the app's own browser, so nothing else is downloaded.

```bash
npm run build
npm run smoke                                  # the app built from this checkout (on Linux: xvfb-run -a npm run smoke)
npm run smoke -- --exe "C:\path\to\Leather Quoting System.exe"                  # an installed app
npm run smoke -- --exe <new.exe> --upgrade-from <old.exe>                       # also run S14
npm run smoke -- --only S05,S06                # just some scenarios
```
Other options: `--out <folder>`, `--keep` (keep the temporary data folders), `--data <folder>` (all scenarios share one folder: **never point this at real data**).
The exit code is 0 only if at least one scenario passed and none failed.

## What a run writes (in `smoke-results/<time>/`)
| File | Use |
|---|---|
| `report.md` | **Read this first.** Environment, a PASS/FAIL/SKIP table, and for every failure: the failed step, what was expected and what was seen, a screenshot, the screen text, console errors and the app's own log |
| `run.jsonl` | Every event as one JSON line, with time, scenario and step |
| `summary.json` | The same results for programs |
| `screenshots/` | A picture at each failure (and a few key screens on success) |
| `app-logs/` | A copy of the app's own log from each scenario |

**To get Claude to look at a run,** send `report.md` and `run.jsonl` (or paste `report.md`). Failure messages name the actual value, for example
`expected "R4,050.00" in .totals-host, but it shows: "Sub total R4,500.00 Discount (-) R45.00 Total R4,455.00"`.

## Limits
- Verified so far only against the **development build on Linux**. Running against an **installed app on Windows** (`--exe`) has not been tried yet.
- S14 was exercised with a stand-in for the older app (the same code), which proves the machinery but **not** compatibility between two real versions. Use two real installers for that.
- S11 and S12 depend on the app's update and "what's new" features; a real update arriving is not covered.
- A lost half-finished quote when switching screens is a known bug (ticket #46); a scenario for it will be added with the fix.
