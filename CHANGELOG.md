# Changelog

## v0.3.0 - 2026-11-28

- Auto-update from public GitHub Releases, with a what's-new notice (#32)
- Fix the Release workflow: create the tag through the Release API, not git push (#35)
- Update the v0.2.0 changelog with the four later merges (#28)
- Release flow without direct pushes to protected branches (#22)
- Split the PDF totals sweep into ranges so it stays under 5 s on Windows (#26)
- Record data-at-rest decision: no encryption by design (#20)
- Document claude/user ticket labels (#18)
- Prepare release v0.2.0 (#16)
- Validate IPC senders and allowlist service methods (#10)
- Test PDF layout against spec 6.3 (overlap, clipping, repeated header, totals together) (#12)
- Pin GitHub Actions to commit SHAs and use a read-only CI token (#11)
- docs: testing rules, tests must trace to requirements
- docs: tickets for every change; branches prefixed with issue number
- docs: one branch + PR per change into dev; assistants never merge
- chore: PR-based versioned releases, Node 26, zero known vulnerabilities
- chore: add master/dev branching workflow, promote and rollback scripts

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

