// Release workflows and script files (F1, F2, F8).
// Split out of the old tests/releaseFlow.test.ts (ticket #71) with the tests moved word for word. Requirements:
//   F1  No workflow or script ever pushes to the protected branches dev or master (rulesets require pull requests).
//   F2  The installer build depends only on the tag, never on a push to a protected branch.
//   F8  Shell scripts are always checked out with LF line endings (Windows CRLF breaks bash).
import { describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import { readText } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1).
// These tests run the real release scripts: each scenario spawns dozens of git/bash/npm processes. That takes ~0.4 s on Linux but 6 to 10 s on the
// Windows CI runner, where starting a process is slow. vitest's 5 s default is a harness setting, not a requirement of the scripts, so the per-test
// limit is raised for THIS FILE ONLY. A hung script is still caught: every spawned process has its own hard timeout (PROCESS_LIMIT_MS) and fails the test.
vi.setConfig({ testTimeout: 120_000 });

// ---------- F1 / F2 / F8: the files in this repository ----------
describe('F1/F2 workflows never push to protected branches; the installer needs only the tag', () => {
  // Only what runs matters here, not the explanatory comments (which may well mention `git push`).
  const noComments = (t: string) => t.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  const release = noComments(readText('.github/workflows/release.yml'));
  const rollback = noComments(readText('.github/workflows/rollback.yml'));
  const PUSH_PROTECTED = /git push[^\n]*(\bdev\b|\bmaster\b|HEAD:)/;

  it('release.yml has no push to dev or master and no sync/merge step', () => {
    expect(release).not.toMatch(PUSH_PROTECTED);
    expect(release).not.toMatch(/merge -s ours/);
    expect(release).not.toMatch(/Sync master/i);
  });
  it('release.yml: the installer job needs only the tag job, and nothing in release.yml pushes anything (issue #34: the tag is created by the Release API)', () => {
    expect(release).toMatch(/installer:\s*\n\s*needs: tag\b/);
    expect(release.split('\n').filter(l => /git push/.test(l))).toEqual([]);
  });
  it('rollback.yml has no push to dev or master and no installer job (the Release workflow builds it after the PR merges)', () => {
    expect(rollback).not.toMatch(PUSH_PROTECTED);
    expect(rollback).not.toMatch(/installer\.yml/);
  });
  it('the scripts push only the release/rollback branch, never dev or master', () => {
    for (const f of ['prepare-release.sh', 'rollback.sh']) {
      const pushes = readText(join('scripts', f)).split('\n').filter(l => /git push/.test(l) && !l.trim().startsWith('#'));
      expect(pushes.length, f).toBeGreaterThan(0);
      for (const l of pushes) { expect(l, f).toContain('"$BRANCH"'); expect(l, f).not.toMatch(/\bdev\b|\bmaster\b/); }
    }
  });
});

describe('F8 shell scripts keep LF line endings on every platform', () => {
  it('.gitattributes marks *.sh as text with eol=lf', () => {
    expect(readText('.gitattributes')).toMatch(/^\*\.sh\s+text\s+eol=lf\s*$/m);
  });
});
