// prepare-release.sh (F3, F4, F5).
// Split out of the old tests/releaseFlow.test.ts (ticket #71) with the tests moved word for word. Requirements:
//   F3  A release is prepared as a short-lived branch cut from master holding dev's contents as ONE commit, pushed for a squash-merge PR.
//   F4  Changelog lists only what is new since the last release; older entries are kept; the version is bumped; .release-base records what was released.
//   F5  Bad input is refused (not newer, nothing new, dirty tree, branch exists) and leaves the repo as it was.
import { describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { commitFile, files, git, gitEnv, makeRepo, remoteRefs, remoteTip, script, show, squashMerge } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1).
// These tests run the real release scripts: each scenario spawns dozens of git/bash/npm processes. That takes ~0.4 s on Linux but 6 to 10 s on the
// Windows CI runner, where starting a process is slow. vitest's 5 s default is a harness setting, not a requirement of the scripts, so the per-test
// limit is raised for THIS FILE ONLY. A hung script is still caught: every spawned process has its own hard timeout (PROCESS_LIMIT_MS) and fails the test.
vi.setConfig({ testTimeout: 120_000 });

describe('F3/F4 prepare-release.sh builds the release branch', () => {
  it('makes ONE commit on top of master with dev contents, bumped version, new changelog entry, .release-base; pushes only that branch', () => {
    const { w } = makeRepo();
    commitFile(w, 'a.txt', 'one\n', 'feat: one'); commitFile(w, 'b.txt', 'two\n', 'feat: two');
    const devTip = git(w, 'rev-parse', 'HEAD');
    const before = { dev: remoteTip(w, 'dev'), master: remoteTip(w, 'master') };

    const r = script(w, 'prepare-release.sh', ['0.2.0', '14']);
    expect(r.ok, r.out).toBe(true);

    expect(remoteTip(w, '14-release-v0.2.0')).toMatch(/^[0-9a-f]{40}$/);          // branch pushed
    expect(remoteTip(w, 'dev')).toBe(before.dev); expect(remoteTip(w, 'master')).toBe(before.master); // protected branches untouched
    git(w, 'fetch', '-q', 'origin');
    expect(git(w, 'rev-list', '--count', 'origin/master..origin/14-release-v0.2.0')).toBe('1'); // exactly one commit over master
    expect(git(w, 'rev-parse', 'origin/14-release-v0.2.0~1')).toBe(remoteTip(w, 'master'));
    expect(files(w, 'origin/14-release-v0.2.0')).toEqual(expect.arrayContaining(['a.txt', 'b.txt', 'CHANGELOG.md', '.release-base']));
    expect(show(w, 'origin/14-release-v0.2.0', 'a.txt')).toBe('one\n');
    expect(JSON.parse(show(w, 'origin/14-release-v0.2.0', 'package.json')).version).toBe('0.2.0');
    expect(JSON.parse(show(w, 'origin/14-release-v0.2.0', 'package-lock.json')).version).toBe('0.2.0');
    const log = show(w, 'origin/14-release-v0.2.0', 'CHANGELOG.md');
    expect(log).toMatch(/^# Changelog\n\n## v0\.2\.0 - \d{4}-\d{2}-\d{2}\n\n- feat: two\n- feat: one\n/);
    expect(show(w, 'origin/14-release-v0.2.0', '.release-base').trim()).toBe(devTip);
    expect(git(w, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('dev');               // the user's checkout is left where it was
    expect(git(w, 'status', '--porcelain')).toBe('');
  });

  it('the release branch passes the release gate (check-release.sh)', () => {
    const { w } = makeRepo();
    commitFile(w, 'a.txt', 'one\n', 'feat: one');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '14']).ok).toBe(true);
    git(w, 'checkout', '-q', '14-release-v0.2.0');
    const gate = script(w, 'check-release.sh', []);
    expect(gate.ok, gate.out).toBe(true);
    expect(gate.out).toContain('Release check OK: v0.2.0');
  });

  it('SECOND release: changelog lists only what is new since .release-base, keeps the older entry, and removed files are removed', () => {
    const { w } = makeRepo();
    commitFile(w, 'a.txt', 'one\n', 'feat: one'); commitFile(w, 'gone.txt', 'x\n', 'feat: add gone');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '14']).ok).toBe(true);
    squashMerge(w, '14-release-v0.2.0', '0.2.0');
    git(w, 'rm', '-q', 'gone.txt'); gitEnv(w, {}, 'commit', '-q', '-m', 'fix: remove gone'); git(w, 'push', '-q', 'origin', 'dev');
    commitFile(w, 'c.txt', 'three\n', 'feat: three');
    const r = script(w, 'prepare-release.sh', ['0.3.0', '15']);
    expect(r.ok, r.out).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    const log = show(w, 'origin/15-release-v0.3.0', 'CHANGELOG.md');
    expect(log).toMatch(/## v0\.3\.0 - [\d-]+\n\n- feat: three\n- fix: remove gone\n\n## v0\.2\.0 - [\d-]+\n\n- feat: add gone\n- feat: one\n/);
    expect(log).not.toMatch(/## v0\.3\.0[^#]*feat: one/);                          // old changes are not repeated
    expect(files(w, 'origin/15-release-v0.3.0')).not.toContain('gone.txt');
    expect(git(w, 'rev-list', '--count', 'origin/master..origin/15-release-v0.3.0')).toBe('1');
  });

  it('with no .release-base (like a release merged straight from dev) it falls back to commits newer than the last tag', () => {
    const { w } = makeRepo();
    commitFile(w, 'a.txt', 'old\n', 'feat: old', '2026-01-10T12:00:00Z');
    // a release commit WITHOUT .release-base, tagged on 2026-02-01
    git(w, 'checkout', '-q', 'master'); git(w, 'read-tree', '-u', '--reset', 'dev');
    gitEnv(w, { GIT_AUTHOR_DATE: '2026-02-01T12:00:00Z', GIT_COMMITTER_DATE: '2026-02-01T12:00:00Z' }, 'commit', '-q', '-m', 'Release v0.2.0');
    gitEnv(w, { GIT_COMMITTER_DATE: '2026-02-01T12:00:00Z' }, 'tag', '-a', 'v0.2.0', '-m', 'v0.2.0');
    git(w, 'push', '-q', 'origin', 'master', 'v0.2.0'); git(w, 'checkout', '-q', 'dev');
    commitFile(w, 'b.txt', 'new\n', 'feat: new', '2026-03-01T12:00:00Z');
    const r = script(w, 'prepare-release.sh', ['0.3.0', '15']);
    expect(r.ok, r.out).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    expect(show(w, 'origin/15-release-v0.3.0', 'CHANGELOG.md')).toMatch(/## v0\.3\.0 - [\d-]+\n\n- feat: new\n/);
    expect(show(w, 'origin/15-release-v0.3.0', 'CHANGELOG.md')).not.toContain('feat: old');
  });
});

describe('F5 prepare-release.sh refuses bad input and leaves everything as it was', () => {
  const untouched = (w: string, refsBefore: string) => {
    expect(remoteRefs(w)).toBe(refsBefore);
    expect(git(w, 'status', '--porcelain')).toBe('');
    expect(git(w, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('dev');
    expect(git(w, 'branch', '--list', '*release*')).toBe('');
  };
  it.each([['0.1.0', 'the same as the latest tag'], ['0.0.9', 'older than the latest tag']])('refuses version %s (%s)', (v) => {
    const { w } = makeRepo(); commitFile(w, 'a.txt', 'one\n', 'feat: one'); const refs = remoteRefs(w);
    const r = script(w, 'prepare-release.sh', [v, '14']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/must be newer than the latest release v0\.1\.0/);
    untouched(w, refs);
  });
  it('refuses when dev has nothing new since the last release', () => {
    const { w } = makeRepo(); const refs = remoteRefs(w);
    const r = script(w, 'prepare-release.sh', ['0.2.0', '14']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/Nothing to release/);
    untouched(w, refs);
  });
  it('refuses a dirty working tree', () => {
    const { w } = makeRepo(); commitFile(w, 'a.txt', 'one\n', 'feat: one'); const refs = remoteRefs(w);
    writeFileSync(join(w, 'a.txt'), 'uncommitted\n');
    const r = script(w, 'prepare-release.sh', ['0.2.0', '14']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/not clean/);
    expect(remoteRefs(w)).toBe(refs);
  });
  it('refuses when the release branch already exists, and a missing or invalid ticket number', () => {
    const { w } = makeRepo(); commitFile(w, 'a.txt', 'one\n', 'feat: one');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '14']).ok).toBe(true);
    const refs = remoteRefs(w);
    expect(script(w, 'prepare-release.sh', ['0.2.0', '14']).out).toMatch(/already exists/);
    expect(script(w, 'prepare-release.sh', ['0.2.0']).out).toMatch(/Usage/);
    expect(script(w, 'prepare-release.sh', ['0.2.0', 'abc']).out).toMatch(/Usage/);
    expect(script(w, 'prepare-release.sh', ['v0.2', '14']).out).toMatch(/Usage/);
    expect(remoteRefs(w)).toBe(refs);
  });
});

