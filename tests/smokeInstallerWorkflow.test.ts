// Ticket #48 (owner: build it). Requirements for .github/workflows/smoke-installer.yml, checked statically; whether it WORKS on GitHub is untested until it has run:
//   W1 It starts only by hand (workflow_dispatch): never on push or pull request, so it costs nothing unless the owner presses the button.
//   W2 It only READS: contents: read, uses no token at all (the repository is public; the project rule is no token anywhere), and it never creates, edits or deletes a release, tag or branch, and never pushes.
//   W3 The typed inputs are passed through environment variables and the tag is checked against vN.N.N before use (no script injection from an input).
//   W4 It runs on a fresh Windows machine, installs silently, tests the INSTALLED app, and always keeps the report as an artifact and in the log.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const wf = readFileSync('.github/workflows/smoke-installer.yml', 'utf8').replace(/\r\n/g, '\n');

describe('smoke-installer workflow (#48)', () => {
  it('W1 manual start only', () => {
    expect(wf).toMatch(/^on:\n  workflow_dispatch:/m);
    expect(wf).not.toMatch(/^\s+(push|pull_request|pull_request_target|schedule|workflow_run|release):/m);
  });
  it('W2 read-only: contents read, no release/tag/branch changes, no push', () => {
    expect(wf).toMatch(/^permissions:\n  contents: read$/m);
    expect(wf).not.toMatch(/GH_TOKEN|GITHUB_TOKEN|gh release (create|edit|delete|upload)|git push|git tag|action-gh-release|gh api[^\n]*-X\s*(POST|PUT|PATCH|DELETE)/i);
  });
  it('W3 inputs go through env vars, never straight into a script, and the tag is validated', () => {
    expect(wf).not.toMatch(/\$\{\{\s*inputs\.[^}]*\}\}[^\n]*\n[^\n]*run:/);
    const runBlocks = wf.split('\n').filter(l => /^\s+run:/.test(l) || /^\s{10,}\S/.test(l)).join('\n');
    expect(runBlocks).not.toMatch(/\$\{\{\s*inputs\./);                           // inputs are only read in the env: block
    expect(wf).toMatch(/TAG_INPUT: \$\{\{ inputs\.tag \}\}/);
    expect(wf).toContain("'^v\\d+\\.\\d+\\.\\d+$'");
  });
  it('W5 finds both the old and the renamed (#111) installer and app names', () => {
    expect(wf).toContain('Quote.ED-Setup-'); expect(wf).toContain('LeatherQuotingSystem-Setup-');
    expect(wf).toContain("'Quote.ED.exe'"); expect(wf).toContain("'Leather Quoting System.exe'");
  });
  it('W4 fresh Windows machine, silent install, tests the installed app, report always kept', () => {
    expect(wf).toContain('runs-on: windows-latest');
    expect(wf).toMatch(/'\/S'/); expect(wf).toContain('/D=');
    expect(wf).toMatch(/npm run smoke -- --exe/);
    expect(wf).toMatch(/--upgrade-from/);
    expect(wf).toMatch(/Print the report[\s\S]*?if: always\(\)/);
    expect(wf).toMatch(/upload-artifact@[0-9a-f]{40}[\s\S]*?if: always\(\)/);
  });
});
