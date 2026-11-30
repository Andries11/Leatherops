// rollback.sh and check-release.sh (F6, F7).
// Split out of the old tests/releaseFlow.test.ts (ticket #71) with the tests moved word for word. Requirements:
//   F6  Rollback reverts ONE version on a branch cut from master and pushes only that branch; real conflicts are refused cleanly.
//   F7  check-release.sh prints the previous version once (issue #15 comment).
import { describe, expect, it, vi } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitFile, files, git, makeRepo, remoteRefs, remoteTip, run, script, show, squashMerge } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1).
// These tests run the real release scripts: each scenario spawns dozens of git/bash/npm processes. That takes ~0.4 s on Linux but 6 to 10 s on the
// Windows CI runner, where starting a process is slow. vitest's 5 s default is a harness setting, not a requirement of the scripts, so the per-test
// limit is raised for THIS FILE ONLY. A hung script is still caught: every spawned process has its own hard timeout (PROCESS_LIMIT_MS) and fails the test.
vi.setConfig({ testTimeout: 120_000 });

describe('F6 rollback.sh reverts ONE version on a branch and pushes only that branch', () => {
  /** v0.2.0 adds b.txt, v0.3.0 adds c.txt (the "bad" one), v0.4.0 adds d.txt. */
  function threeReleases() {
    const r = makeRepo();
    commitFile(r.w, 'b.txt', 'b\n', 'feat: b'); expect(script(r.w, 'prepare-release.sh', ['0.2.0', '2']).ok).toBe(true); squashMerge(r.w, '2-release-v0.2.0', '0.2.0');
    commitFile(r.w, 'c.txt', 'bad\n', 'feat: c'); expect(script(r.w, 'prepare-release.sh', ['0.3.0', '3']).ok).toBe(true); squashMerge(r.w, '3-release-v0.3.0', '0.3.0');
    commitFile(r.w, 'd.txt', 'd\n', 'feat: d'); expect(script(r.w, 'prepare-release.sh', ['0.4.0', '4']).ok).toBe(true); squashMerge(r.w, '4-release-v0.4.0', '0.4.0');
    return r;
  }
  it('removes only the bad version\'s change, keeps later versions, bumps the version, keeps the changelog history and .release-base', () => {
    const { w } = threeReleases();
    git(w, 'fetch', '-q', 'origin');
    const before = { dev: remoteTip(w, 'dev'), master: remoteTip(w, 'master'), base: show(w, 'origin/master', '.release-base') };
    const r = script(w, 'rollback.sh', ['0.3.0', '0.4.1']);
    expect(r.ok, r.out).toBe(true);
    expect(remoteTip(w, 'dev')).toBe(before.dev); expect(remoteTip(w, 'master')).toBe(before.master); // protected branches untouched
    git(w, 'fetch', '-q', 'origin');
    const b = 'origin/rollback/v0.3.0-in-v0.4.1';
    expect(git(w, 'rev-list', '--count', `origin/master..${b}`)).toBe('1');
    expect(files(w, b)).toEqual(expect.arrayContaining(['b.txt', 'd.txt']));
    expect(files(w, b)).not.toContain('c.txt');
    expect(JSON.parse(show(w, b, 'package.json')).version).toBe('0.4.1');
    const log = show(w, b, 'CHANGELOG.md');
    expect(log).toMatch(/^# Changelog\n\n## v0\.4\.1 - [\d-]+\n\n- Reverted v0\.3\.0 \(introduced an issue\)\n\n## v0\.4\.0/);
    expect(log).toContain('## v0.3.0'); expect(log).toContain('## v0.2.0');
    expect(show(w, b, '.release-base')).toBe(before.base);                           // what was released is unchanged
    expect(git(w, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('dev'); expect(git(w, 'status', '--porcelain')).toBe('');
  });
  it('REFUSES when later versions changed the same lines: no branch pushed, nothing changed', () => {
    const { w } = makeRepo();
    commitFile(w, 'a.txt', 'v2\n', 'feat: a v2'); expect(script(w, 'prepare-release.sh', ['0.2.0', '2']).ok).toBe(true); squashMerge(w, '2-release-v0.2.0', '0.2.0');
    commitFile(w, 'a.txt', 'v3\n', 'feat: a v3'); expect(script(w, 'prepare-release.sh', ['0.3.0', '3']).ok).toBe(true); squashMerge(w, '3-release-v0.3.0', '0.3.0');
    const refs = remoteRefs(w);
    const r = script(w, 'rollback.sh', ['0.2.0', '0.3.1']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/conflicts with later changes/);
    expect(remoteRefs(w)).toBe(refs); expect(git(w, 'status', '--porcelain')).toBe('');
    expect(git(w, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('dev'); expect(git(w, 'branch', '--list', 'rollback/*')).toBe('');
  });
  it('refuses an unknown bad version and a new version that already exists', () => {
    const { w } = threeReleases(); const refs = remoteRefs(w);
    expect(script(w, 'rollback.sh', ['9.9.9', '9.9.10']).out).toMatch(/does not exist/);
    expect(script(w, 'rollback.sh', ['0.3.0', '0.4.0']).out).toMatch(/already exists/);
    expect(remoteRefs(w)).toBe(refs);
  });
});

describe('F7 check-release.sh message (issue #15)', () => {
  it('prints the previous version exactly once', () => {
    const { w } = makeRepo(); commitFile(w, 'a.txt', 'one\n', 'feat: one');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '14']).ok).toBe(true); git(w, 'checkout', '-q', '14-release-v0.2.0');
    const gate = script(w, 'check-release.sh', []);
    expect(gate.out.trim()).toBe('Release check OK: v0.2.0 (previous: v0.1.0)');
  });
  it('says "previous: none" when there is no earlier release tag', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lq-flow-')); mkdirSync(join(dir, 'scripts')); copyFileSync('scripts/check-release.sh', join(dir, 'scripts', 'check-release.sh'));
    writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"0.1.0"}\n'); writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## v0.1.0 - 2026-01-01\n\n- first\n');
    git(dir, 'init', '-q');
    // #37: "no earlier release" now means GitHub has no release tags, so the repo needs a reachable (empty) remote.
    run(dir, 'git', ['init', '-q', '--bare', join(dir, 'remote.git')]); git(dir, 'remote', 'add', 'origin', join(dir, 'remote.git'));
    mkdirSync(join(dir, 'scripts', 'lib')); copyFileSync(join('scripts', 'lib', 'remote-tags.sh'), join(dir, 'scripts', 'lib', 'remote-tags.sh'));
    expect(script(dir, 'check-release.sh', []).out.trim()).toBe('Release check OK: v0.1.0 (previous: none)');
    expect(existsSync(join(dir, 'CHANGELOG.md'))).toBe(true);
  });
});

