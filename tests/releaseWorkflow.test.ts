// Requirements under test: GitHub issue #34 "First real Release run failed: tag step rejected".
// The run failed because (1) the workflow trusted the runner's tag list, which is empty because tags are not fetched, so it tried to create a
// baseline tag, and (2) GitHub refuses a `git push` of a tag from the workflow token when the tagged commit contains workflow files.
//   T1  No workflow runs `git push` or `git tag`. The tag is created by the GitHub Release API, server-side, at the release commit.
//   T2  Whether the version tag already exists is decided by asking GitHub (`git ls-remote`), never by the runner's local tag list.
//   T3  The tag step, run for real: with no tags at all, with the tag already on this commit (lightweight or annotated), with it on a different
//       commit, and with unrelated tags. It never changes the remote and always reports the tag and the commit.
//   T4  The installer job checks out the release COMMIT (the tag may not exist yet) and creates the release/tag at that commit.
//   T5  The one-time "baseline" tag logic is gone.
import { describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Each scenario starts several git/bash processes, which is slow on the Windows CI runner (see PR #22: owner-approved exception for release tests).
vi.setConfig({ testTimeout: 120_000 });
const LIMIT = 60_000;

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
/** The workflow without full-line comments: the tests are about what runs, not what the comments say. */
const commands = (p: string) => read(p).split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
const release = commands('.github/workflows/release.yml');
const installer = commands('.github/workflows/installer.yml');
const rollback = commands('.github/workflows/rollback.yml');

describe('T1 no workflow pushes refs; the release API creates the tag', () => {
  it.each([['release.yml', release], ['installer.yml', installer], ['rollback.yml', rollback]])('%s contains no `git push` and no `git tag`', (_n, text) => {
    expect(text).not.toMatch(/\bgit push\b/);
    expect(text).not.toMatch(/\bgit tag\b/);
  });
});

describe('T2/T5 the tag decision asks GitHub, and the baseline logic is gone', () => {
  it('uses git ls-remote and never the local tag list', () => {
    const script = tagScript();
    expect(script).toMatch(/git ls-remote/);
    expect(script).not.toMatch(/git tag\b/);
    expect(script).not.toMatch(/rev-parse[^\n]*refs\/tags/);
  });
  it('has no baseline-tag logic', () => {
    expect(release).not.toMatch(/baseline/i);
    expect(release).not.toMatch(/HEAD\^/);
  });
});

describe('T4 the installer job builds the release commit and creates the release at it', () => {
  it('release.yml passes the commit to the installer job, which needs only the tag job', () => {
    expect(release).toMatch(/installer:\s*\n\s*needs: tag\b/);
    expect(release).toMatch(/sha:\s*\$\{\{\s*needs\.tag\.outputs\.sha\s*\}\}/);
    expect(release).toMatch(/tag:\s*\$\{\{\s*needs\.tag\.outputs\.tag\s*\}\}/);
  });
  it('installer.yml requires both inputs, checks out the commit, and publishes with tag_name + target_commitish', () => {
    expect(installer).toMatch(/inputs:\s*\n\s*tag:\s*\n\s*required: true\s*\n\s*type: string\s*\n\s*sha:\s*\n\s*required: true\s*\n\s*type: string/);
    expect(installer).toMatch(/ref:\s*\$\{\{\s*inputs\.sha\s*\}\}/);
    expect(installer).not.toMatch(/ref:\s*\$\{\{\s*inputs\.tag\s*\}\}/);     // the tag does not exist yet when the build starts
    expect(installer).toMatch(/tag_name:\s*\$\{\{\s*inputs\.tag\s*\}\}/);
    expect(installer).toMatch(/target_commitish:\s*\$\{\{\s*inputs\.sha\s*\}\}/);
  });
});

// ---------- T3: run the real tag step script ----------
/** The `run:` body of the tag step in release.yml, de-indented. */
function tagScript(): string {
  const m = /- name: Work out the version tag[^\n]*\n\s+id: tag\n\s+run: \|\n((?:[ ]{10}.*\n?)+)/.exec(release);
  expect(m, 'the "Work out the version tag" step with id "tag" must exist in release.yml').not.toBeNull();
  return m![1].split('\n').map(l => l.slice(10)).join('\n');
}

const IDENT = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const run = (cwd: string, cmd: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', timeout: LIMIT, env: { ...process.env, ...IDENT, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (cwd: string, ...a: string[]) => run(cwd, 'git', a).trim();

/** A fake GitHub (bare repo) with one release commit on master whose package.json says 0.2.0, plus a clone that has NO tags (as on the runner). */
function setup(): { work: string; head: string; out: string; seed: string } {
  const dir = mkdtempSync(join(tmpdir(), 'lq-tag-'));
  const remote = join(dir, 'remote.git'), seed = join(dir, 'seed'), work = join(dir, 'work');
  run(dir, 'git', ['init', '-q', '--bare', '-b', 'master', remote]);
  run(dir, 'git', ['clone', '-q', remote, seed]);
  git(seed, 'checkout', '-q', '-b', 'master');
  writeFileSync(join(seed, 'package.json'), '{"name":"x","version":"0.1.0"}\n'); git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'first');
  writeFileSync(join(seed, 'package.json'), '{"name":"x","version":"0.2.0"}\n'); git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'Release v0.2.0');
  git(seed, 'push', '-q', 'origin', 'master');
  run(dir, 'git', ['clone', '-q', '--no-tags', remote, work]);     // like actions/checkout with fetch-tags: false
  return { work, head: git(work, 'rev-parse', 'HEAD'), out: join(dir, 'github_output'), seed };
}
/** Creates a tag in the fake GitHub (through the seed clone) so the runner clone, which has no tags, can only learn of it by asking the remote. */
const seedTag = (seed: string, kind: 'lightweight' | 'annotated', name: string, rev = 'HEAD') => {
  if (kind === 'annotated') git(seed, 'tag', '-a', name, '-m', name, rev); else git(seed, 'tag', name, rev);
  git(seed, 'push', '-q', 'origin', `refs/tags/${name}`);
};
const remoteRefs = (cwd: string) => git(cwd, 'ls-remote', 'origin');
const runTagStep = (work: string, out: string) => {
  writeFileSync(out, '');
  try { run(work, 'bash', ['-c', tagScript()], { GITHUB_OUTPUT: out }); return { ok: true, log: '' }; }
  catch (e) { const x = e as { stdout?: string; stderr?: string }; return { ok: false, log: `${x.stdout ?? ''}${x.stderr ?? ''}` }; }
};
const outputs = (out: string) => Object.fromEntries(read(out).split('\n').filter(Boolean).map(l => l.split('=')));

describe('T3 the tag step, run for real', () => {
  it('REGRESSION (run 46173852190): a clone with NO tags and no remote tags succeeds, reports tag + commit, and pushes nothing', () => {
    const { work, head, out } = setup(); const before = remoteRefs(work);
    expect(git(work, 'tag', '-l')).toBe('');                          // really no tags locally, as on the runner
    const r = runTagStep(work, out);
    expect(r.ok, r.log).toBe(true);
    expect(outputs(out)).toEqual({ tag: 'v0.2.0', sha: head });
    expect(remoteRefs(work)).toBe(before);                            // nothing pushed, nothing created
  });
  it('an unrelated remote tag (such as v0.1.0) does not trigger any baseline behaviour', () => {
    const { work, head, out, seed } = setup(); seedTag(seed, 'annotated', 'v0.1.0', 'HEAD~1'); const before = remoteRefs(work);
    const r = runTagStep(work, out);
    expect(r.ok, r.log).toBe(true); expect(outputs(out)).toEqual({ tag: 'v0.2.0', sha: head }); expect(remoteRefs(work)).toBe(before);
  });
  it.each([['lightweight'], ['annotated']] as const)('the version tag already on THIS commit (%s) is fine, e.g. someone made it by hand', kind => {
    const { work, head, out, seed } = setup(); seedTag(seed, kind, 'v0.2.0', 'HEAD'); const before = remoteRefs(work);
    const r = runTagStep(work, out);
    expect(r.ok, r.log).toBe(true); expect(outputs(out)).toEqual({ tag: 'v0.2.0', sha: head }); expect(remoteRefs(work)).toBe(before);
  });
  it.each([['lightweight'], ['annotated']] as const)('the version tag on a DIFFERENT commit (%s) fails with a clear message', kind => {
    const { work, out, seed } = setup(); seedTag(seed, kind, 'v0.2.0', 'HEAD~1');
    const r = runTagStep(work, out);
    expect(r.ok).toBe(false);
    expect(r.log).toMatch(/v0\.2\.0 already exists on a different commit/);
  });
});
