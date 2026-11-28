# Smoke test report

**Result: PASS**: 13 passed, 0 failed, 1 skipped (of 14 scenarios)

- Started: 2026-11-28T20:17:08.528Z
- Finished: 2026-11-28T20:17:26.404Z
- os: linux 6.18.44-fc-v880
- node: v26.13.1
- mode: dev
- app: dev build from this checkout
- appVersion: 0.2.0
- option exe: (dev build)
- option upgradeFrom: (none)
- option only: (all)

## Scenarios

| ID | Scenario | Result | Time |
|---|---|---|---|
| S01 | First launch: opens on the Dashboard, no login, a visible version, no update notice on a fresh install | PASS | 1.7 s |
| S02 | Business settings save and are still there after a restart | PASS | 0.9 s |
| S03 | Customers: create, search, edit, deactivate and bring back | PASS | 1.5 s |
| S04 | Products and materials: create, and keep a material recipe on a product | PASS | 1.0 s |
| S05 | Quote: product fills defaults, the discount calculates (10 x R450 less 10% = R4,050), issue locks it | PASS | 1.4 s |
| S06 | Quote to invoice: identical values, linked to the quote, no second conversion | PASS | 1.5 s |
| S07 | Invoice payments: partial, overpayment refused, then paid in full | PASS | 1.9 s |
| S08 | PDFs: quote and invoice save as real documents with the right content and no VAT or tax | PASS | 1.6 s |
| S09 | Backup and restore: restore returns the data to the backup; a damaged file is refused | PASS | 1.1 s |
| S10 | Everything survives closing and reopening the app (customer, quote, invoice) | PASS | 1.9 s |
| S11 | Updates: version shown, switch on by default, a friendly status, never a technical error | PASS | 0.4 s |
| S12 | After an update the app says so and lists the changes, once | PASS | 1.9 s |
| S13 | Hardening: the page cannot reach Node, internals, or outside hosts | PASS | 0.4 s |
| S14 | Upgrade: data made by an older version is intact and usable in the version under test | SKIP | 0.0 s |

## Skipped

- S14 Upgrade: data made by an older version is intact and usable in the version under test: needs --upgrade-from <path to the older installed app>
