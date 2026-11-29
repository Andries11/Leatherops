import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Ticket #95: scripts/dev/sync-after-release.sh. Requirement: after a squash release, dev gets master's version, CHANGELOG and
// .release-base, keeps ALL of its own code, never conflicts, and ends up with no commits that master lacks in its history ("behind 0").
const script = resolve('scripts/dev/sync-after-release.sh');
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim();

describe('sync-after-release.sh (#95)', () => {
  it('takes only the release bookkeeping from master, keeps dev code, and records master as merged', () => {
    const root = mkdtempSync(join(tmpdir(), 'sync-'));
    const origin = join(root, 'origin.git'), work = join(root, 'work');
    git(root, 'init', '-q', '--bare', '-b', 'master', origin);
    git(root, 'clone', '-q', origin, work);
    const put = (f: string, c: string) => writeFileSync(join(work, f), c);
    const pkg = (v: string) => JSON.stringify({ name: 'x', version: v, lockfileVersion: 3 }, null, 2).replace('"lockfileVersion": 3', '"lockfileVersion": 3') + '\n';
    put('package.json', pkg('0.3.0')); put('code.txt', 'old\n'); put('CHANGELOG.md', '# Changelog\n');
    git(work, 'add', '-A'); git(work, 'commit', '-qm', 'base'); git(work, 'push', '-q', 'origin', 'HEAD:master', 'HEAD:dev');
    // dev gets new work (different code file, and the same file master will also touch -> would conflict in a plain merge)
    git(work, 'checkout', '-q', '-b', 'dev'); put('code.txt', 'new dev code\n'); git(work, 'commit', '-qam', 'dev work'); git(work, 'push', '-q', 'origin', 'dev');
    // master gets a squashed release: version bump, changelog, .release-base, and its own copy of code.txt
    git(work, 'checkout', '-q', 'master'); put('package.json', pkg('0.4.0')); put('CHANGELOG.md', '# Changelog\n\n## v0.4.0\n');
    put('.release-base', 'abc\n'); put('code.txt', 'squashed copy\n'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'Release v0.4.0'); git(work, 'push', '-q', 'origin', 'master');
    git(work, 'checkout', '-q', 'dev');

    // CI machines have no git identity configured (the real Windows run said "Committer identity unknown"), so the test supplies one.
    const who = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
    execFileSync('bash', [script, '95'], { cwd: work, encoding: 'utf8', env: { ...process.env, ...who } });

    const read = (f: string) => readFileSync(join(work, f), 'utf8').replace(/\r\n/g, '\n');   // Windows git may check files out with CRLF; the content is what matters
    expect(git(work, 'branch', '--show-current')).toBe('95-sync-master-into-dev');
    expect(JSON.parse(read('package.json')).version).toBe('0.4.0');          // master's version
    expect(read('CHANGELOG.md')).toContain('## v0.4.0');                      // master's changelog
    expect(read('.release-base')).toBe('abc\n');                              // master's release marker
    expect(read('code.txt')).toBe('new dev code\n');                          // dev's code untouched
    expect(git(work, 'rev-list', '--count', 'origin/master', '--not', 'HEAD')).toBe('0'); // master fully contained: "behind 0"
    expect(git(work, 'status', '--porcelain')).toBe('');
  }, 120_000);

  it('refuses to run without a ticket number', () => {
    expect(() => execFileSync('bash', [script], { stdio: 'pipe' })).toThrow();
  });
});
