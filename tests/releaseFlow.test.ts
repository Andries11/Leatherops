// Requirements under test: GitHub issues #21 and #15, and the owner's decision "A" on #21:
//   F1  No workflow or script ever pushes to the protected branches dev or master (rulesets require pull requests).
//   F2  The installer build depends only on the tag, never on a push to a protected branch.
//   F3  A release is prepared as a short-lived branch cut from master holding dev's contents as ONE commit, pushed for a squash-merge PR.
//   F4  Changelog lists only what is new since the last release; older entries are kept; the version is bumped; .release-base records what was released.
//   F5  Bad input is refused (not newer, nothing new, dirty tree, branch exists) and leaves the repo as it was.
//   F6  Rollback reverts ONE version on a branch cut from master and pushes only that branch; real conflicts are refused cleanly.
//   F7  check-release.sh prints the previous version once (issue #15 comment).
//   F8  Shell scripts are always checked out with LF line endings (Windows CRLF breaks bash).
import { describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1).
// These tests run the real release scripts: each scenario spawns dozens of git/bash/npm processes. That takes ~0.4 s on Linux but 6 to 10 s on the
// Windows CI runner, where starting a process is slow. vitest's 5 s default is a harness setting, not a requirement of the scripts, so the per-test
// limit is raised for THIS FILE ONLY. A hung script is still caught: every spawned process has its own hard timeout (PROCESS_LIMIT_MS) and fails the test.
vi.setConfig({ testTimeout: 120_000 });
const PROCESS_LIMIT_MS = 60_000;

const readText = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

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

// ---------- scenario helpers: a fake GitHub (bare repo) and a working clone ----------
const IDENT = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', SKIP_CHECKS: '1' };
const run = (cwd: string, cmd: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', timeout: PROCESS_LIMIT_MS, env: { ...process.env, ...IDENT, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (cwd: string, ...args: string[]) => run(cwd, 'git', args).trim();
const gitEnv = (cwd: string, env: Record<string, string>, ...args: string[]) => run(cwd, 'git', args, env).trim();

interface Repo { dir: string; w: string }
function makeRepo(): Repo {
  const dir = mkdtempSync(join(tmpdir(), 'lq-flow-'));
  const remote = join(dir, 'remote.git'), w = join(dir, 'work');
  run(dir, 'git', ['init', '-q', '--bare', '-b', 'master', remote]);
  run(dir, 'git', ['clone', '-q', remote, w]);
  mkdirSync(join(w, 'scripts'));
  for (const f of ['prepare-release.sh', 'rollback.sh', 'check-release.sh']) copyFileSync(join('scripts', f), join(w, 'scripts', f));
  mkdirSync(join(w, 'scripts', 'lib')); copyFileSync(join('scripts', 'lib', 'remote-tags.sh'), join(w, 'scripts', 'lib', 'remote-tags.sh'));
  const pkg = '{"name":"x","version":"0.1.0","lockfileVersion":3,"scripts":{}}\n';
  writeFileSync(join(w, 'package.json'), pkg); writeFileSync(join(w, 'package-lock.json'), pkg); writeFileSync(join(w, 'a.txt'), 'base\n');
  git(w, 'checkout', '-q', '-b', 'master'); git(w, 'add', '-A'); git(w, 'commit', '-q', '-m', 'init');
  git(w, 'tag', '-a', 'v0.1.0', '-m', 'v0.1.0'); git(w, 'push', '-q', 'origin', 'master', '--tags');
  git(w, 'checkout', '-q', '-b', 'dev'); git(w, 'push', '-q', '-u', 'origin', 'dev');
  return { dir, w };
}
const commitFile = (w: string, file: string, content: string, msg: string, date?: string) => {
  writeFileSync(join(w, file), content); git(w, 'add', '-A');
  gitEnv(w, date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}, 'commit', '-q', '-m', msg);
  git(w, 'push', '-q', 'origin', 'dev');
};
const script = (w: string, name: string, args: string[]) => {
  try { return { ok: true, out: run(w, 'bash', [`scripts/${name}`, ...args]) }; }
  catch (e) { const x = e as { stdout?: string; stderr?: string }; return { ok: false, out: `${x.stdout ?? ''}${x.stderr ?? ''}` }; }
};
const remoteRefs = (w: string) => git(w, 'ls-remote', 'origin').split('\n').map(l => l.split('\t').reverse().join(' ')).sort().join('\n');
const remoteTip = (w: string, ref: string) => git(w, 'ls-remote', 'origin', `refs/heads/${ref}`).split('\t')[0];
/** File contents exactly as committed (NOT trimmed, so trailing newlines are visible), with LF line endings. */
const show = (w: string, rev: string, file: string) => run(w, 'git', ['show', `${rev}:${file}`]).replace(/\r\n/g, '\n');
const files = (w: string, rev: string) => git(w, 'ls-tree', '-r', '--name-only', rev).split('\n');

/** What GitHub's "Squash and merge" of the release PR does: master gets ONE commit with the branch's tree; the workflow tags it. */
function squashMerge(w: string, branch: string, version: string) {
  git(w, 'checkout', '-q', 'master'); git(w, 'pull', '-q', '--ff-only', 'origin', 'master');
  git(w, 'read-tree', '-u', '--reset', `origin/${branch}`);
  git(w, 'commit', '-q', '-m', `Release v${version} (#PR)`);
  git(w, 'tag', '-a', `v${version}`, '-m', `v${version}`); git(w, 'push', '-q', 'origin', 'master', `v${version}`);
  git(w, 'checkout', '-q', 'dev');
}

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

// Ticket #37: "latest release" and "does this tag exist" come from GitHub (the bare repo here), never from the local clone.
describe('F9 release scripts ask GitHub for tags, never the local clone (#37)', () => {
  it('prepare-release.sh ignores a local-only tag that is NOT on GitHub', () => {
    const { w } = makeRepo(); git(w, 'tag', 'v9.9.9'); commitFile(w, 'a.txt', 'one\n', 'feat: one');
    const r = script(w, 'prepare-release.sh', ['0.2.0', '14']);
    expect(r.ok, r.out).toBe(true); // with local tags it refused: "must be newer than the latest release v9.9.9"
  });
  it('prepare-release.sh honours GitHub\'s ANNOTATED tag even when the clone has no tags', () => {
    const { w } = makeRepo(); git(w, 'tag', '-d', 'v0.1.0'); commitFile(w, 'a.txt', 'one\n', 'feat: one');
    const r = script(w, 'prepare-release.sh', ['0.1.0', '14']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/newer than the latest release v0\.1\.0/);
  });
  it('prepare-release.sh honours GitHub\'s LIGHTWEIGHT tag even when the clone has no tags', () => {
    const { w } = makeRepo(); git(w, 'tag', 'v0.1.5'); git(w, 'push', '-q', 'origin', 'v0.1.5'); git(w, 'tag', '-d', 'v0.1.5'); git(w, 'tag', '-d', 'v0.1.0');
    commitFile(w, 'a.txt', 'one\n', 'feat: one');
    const r = script(w, 'prepare-release.sh', ['0.1.5', '14']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/newer than the latest release v0\.1\.5/);
  });
  it('check-release.sh ignores a local-only tag, and refuses a version that is not newer than GitHub\'s latest', () => {
    const { w } = makeRepo(); git(w, 'tag', 'v9.9.9');
    const pkg = (v: string) => `{"name":"x","version":"${v}","lockfileVersion":3,"scripts":{}}\n`;
    writeFileSync(join(w, 'package.json'), pkg('0.1.1')); writeFileSync(join(w, 'CHANGELOG.md'), '# Changelog\n\n## v0.1.1 - 2026-01-01\n\n- x\n');
    expect(script(w, 'check-release.sh', []).ok).toBe(true);
    writeFileSync(join(w, 'package.json'), pkg('0.1.0')); writeFileSync(join(w, 'CHANGELOG.md'), '# Changelog\n\n## v0.1.0 - 2026-01-01\n\n- x\n');
    const r = script(w, 'check-release.sh', []);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/not newer than the latest release v0\.1\.0/);
  });
  it('when GitHub cannot be reached, check-release.sh says "unverified" and does NOT fall back to the local tags', () => {
    const { w, dir } = makeRepo(); git(w, 'remote', 'set-url', 'origin', join(dir, 'nowhere.git'));
    writeFileSync(join(w, 'package.json'), '{"name":"x","version":"0.2.0","lockfileVersion":3,"scripts":{}}\n'); writeFileSync(join(w, 'CHANGELOG.md'), '# Changelog\n\n## v0.2.0 - 2026-01-01\n\n- x\n');
    const r = script(w, 'check-release.sh', []);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/unverified/i); // the local tag v0.1.0 exists, yet it is not used as a stand-in
  });
  it('when GitHub cannot be reached, prepare-release.sh refuses and creates nothing', () => {
    const { w, dir } = makeRepo(); commitFile(w, 'a.txt', 'one\n', 'feat: one'); git(w, 'remote', 'set-url', 'origin', join(dir, 'nowhere.git'));
    const r = script(w, 'prepare-release.sh', ['0.2.0', '14']);
    expect(r.ok).toBe(false);
    expect(git(w, 'branch', '--list', '*release*')).toBe('');
  });
  it('rollback.sh does not treat a local-only tag as a release', () => {
    const { w } = makeRepo(); git(w, 'tag', 'v0.5.0');
    const r = script(w, 'rollback.sh', ['0.5.0', '0.5.1']);
    expect(r.ok).toBe(false); expect(r.out).toMatch(/Tag v0\.5\.0 does not exist/);
  });
});
