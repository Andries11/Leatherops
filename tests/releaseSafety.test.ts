// Ticket #76 items 2 and 3 (owner: yes). Requirements:
//   R1 rollback.sh: a `git revert` that fails for a reason OTHER than a conflict must stop the script, push nothing and leave the repo as it was.
//      (Before: `|| true` meant it would commit "Reverted vX" with only the version bookkeeping changed.) A real conflict is still handled as before.
//   R2 prepare-release.sh: pressing Ctrl-C (SIGINT) or a TERM/HUP mid-run must clean up: back on the original branch, temporary branch deleted, nothing pushed.
import { describe, expect, it, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitFile, git, makeRepo, remoteRefs, run, script, squashMerge } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1): these tests run the real release scripts, which spawn many
// git/bash processes (slow on the Windows runner). Raised for THIS FILE ONLY, as in the other release-script test files.
vi.setConfig({ testTimeout: 120_000 });

describe('R1 rollback.sh stops when git revert fails for a reason other than a conflict (#76)', () => {
  it('refuses to revert a merge commit (git needs -m), pushes nothing and leaves the repo on its branch', () => {
    const { w } = makeRepo();
    commitFile(w, 'b.txt', 'b\n', 'feat: b'); expect(script(w, 'prepare-release.sh', ['0.2.0', '2']).ok).toBe(true); squashMerge(w, '2-release-v0.2.0', '0.2.0');
    // v0.3.0 is made a MERGE commit on master (reverting one without -m fails, and it is not a conflict).
    git(w, 'checkout', '-q', 'master'); git(w, 'checkout', '-q', '-b', 'side'); commitFile(w, 's.txt', 's\n', 'side');
    git(w, 'checkout', '-q', 'master'); git(w, 'merge', '-q', '--no-ff', '-m', 'Release v0.3.0 (merge)', 'side');
    git(w, 'tag', '-a', 'v0.3.0', '-m', 'v0.3.0'); git(w, 'push', '-q', 'origin', 'master', 'v0.3.0'); git(w, 'checkout', '-q', 'dev');
    git(w, 'fetch', '-q', 'origin');
    const before = remoteRefs(w);
    const r = script(w, 'rollback.sh', ['0.3.0', '0.3.1']);
    expect(r.ok, r.out).toBe(false);
    expect(r.out).toMatch(/not a conflict|could not be reverted|revert failed/i);
    expect(remoteRefs(w)).toBe(before);                                       // nothing pushed
    expect(git(w, 'branch', '--show-current')).toBe('dev');                   // back where we started
    expect(git(w, 'branch', '--list', 'rollback/*')).toBe('');                // temporary branch gone
  });
});

describe('R2 prepare-release.sh cleans up when interrupted (#76)', () => {
  /** A fake `npm` that waits, so the script is caught half way (after it created the release branch). */
  const slowNpm = () => {
    const dir = mkdtempSync(join(tmpdir(), 'fake-npm-'));
    writeFileSync(join(dir, 'npm'), '#!/usr/bin/env bash\nsleep 30\n'); chmodSync(join(dir, 'npm'), 0o755);
    return dir;
  };
  const interruptedRun = async (signal: NodeJS.Signals) => {
    const { w } = makeRepo();
    commitFile(w, 'b.txt', 'b\n', 'feat: b');
    const before = remoteRefs(w);
    const child = spawn('bash', ['scripts/prepare-release.sh', '0.2.0', '2'], { cwd: w, detached: true, stdio: 'ignore', env: { ...process.env, SKIP_CHECKS: '1', PATH: `${slowNpm()}:${process.env.PATH}`, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
    const exited = new Promise<void>(res => child.on('exit', () => res()));
    for (let i = 0; i < 200 && git(w, 'branch', '--show-current') !== '2-release-v0.2.0'; i++) await new Promise(r => setTimeout(r, 50));
    expect(git(w, 'branch', '--show-current')).toBe('2-release-v0.2.0');       // caught mid-run
    process.kill(-child.pid!, signal);                                          // like Ctrl-C: the whole process group
    await exited;
    await new Promise(r => setTimeout(r, 300));
    return { w, before };
  };

  it.skipIf(process.platform === 'win32')('SIGINT (Ctrl-C): original branch restored, temporary branch deleted, nothing pushed', async () => {
    // Skipped on Windows only because Node cannot deliver a real SIGINT/process-group signal there; the static check below runs everywhere.
    const { w, before } = await interruptedRun('SIGINT');
    expect(git(w, 'branch', '--show-current')).toBe('dev');
    expect(git(w, 'branch', '--list', '2-release-v0.2.0')).toBe('');
    expect(remoteRefs(w)).toBe(before);
  });
  it.skipIf(process.platform === 'win32')('SIGTERM: same clean-up', async () => {
    const { w, before } = await interruptedRun('SIGTERM');
    expect(git(w, 'branch', '--show-current')).toBe('dev');
    expect(git(w, 'branch', '--list', '2-release-v0.2.0')).toBe('');
    expect(remoteRefs(w)).toBe(before);
  });
  it('the script traps INT, TERM and HUP as well as ERR (checked on every platform)', () => {
    const src = readFileSync('scripts/prepare-release.sh', 'utf8').replace(/\r\n/g, '\n');
    expect(src).toMatch(/trap [^\n]*\bINT\b[^\n]*\bTERM\b/);
    expect(src).toMatch(/trap [^\n]*\bHUP\b|\bHUP\b[^\n]*\n/);
  });
});
