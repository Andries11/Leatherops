// Shared helpers for the release-script tests (ticket #71): a fake GitHub (bare repo) and a working clone, plus small git/bash runners.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const PROCESS_LIMIT_MS = 60_000;

export const readText = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// ---------- scenario helpers: a fake GitHub (bare repo) and a working clone ----------
export const IDENT = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', SKIP_CHECKS: '1' };
export const run = (cwd: string, cmd: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', timeout: PROCESS_LIMIT_MS, env: { ...process.env, ...IDENT, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
export const git = (cwd: string, ...args: string[]) => run(cwd, 'git', args).trim();
export const gitEnv = (cwd: string, env: Record<string, string>, ...args: string[]) => run(cwd, 'git', args, env).trim();

export interface Repo { dir: string; w: string }
export function makeRepo(): Repo {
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
export const commitFile = (w: string, file: string, content: string, msg: string, date?: string) => {
  writeFileSync(join(w, file), content); git(w, 'add', '-A');
  gitEnv(w, date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}, 'commit', '-q', '-m', msg);
  git(w, 'push', '-q', 'origin', 'dev');
};
export const script = (w: string, name: string, args: string[]) => {
  try { return { ok: true, out: run(w, 'bash', [`scripts/${name}`, ...args]) }; }
  catch (e) { const x = e as { stdout?: string; stderr?: string }; return { ok: false, out: `${x.stdout ?? ''}${x.stderr ?? ''}` }; }
};
export const remoteRefs = (w: string) => git(w, 'ls-remote', 'origin').split('\n').map(l => l.split('\t').reverse().join(' ')).sort().join('\n');
export const remoteTip = (w: string, ref: string) => git(w, 'ls-remote', 'origin', `refs/heads/${ref}`).split('\t')[0];
/** File contents exactly as committed (NOT trimmed, so trailing newlines are visible), with LF line endings. */
export const show = (w: string, rev: string, file: string) => run(w, 'git', ['show', `${rev}:${file}`]).replace(/\r\n/g, '\n');
export const files = (w: string, rev: string) => git(w, 'ls-tree', '-r', '--name-only', rev).split('\n');

/** What GitHub's "Squash and merge" of the release PR does: master gets ONE commit with the branch's tree; the workflow tags it. */
export function squashMerge(w: string, branch: string, version: string) {
  git(w, 'checkout', '-q', 'master'); git(w, 'pull', '-q', '--ff-only', 'origin', 'master');
  git(w, 'read-tree', '-u', '--reset', `origin/${branch}`);
  git(w, 'commit', '-q', '-m', `Release v${version} (#PR)`);
  git(w, 'tag', '-a', `v${version}`, '-m', `v${version}`); git(w, 'push', '-q', 'origin', 'master', `v${version}`);
  git(w, 'checkout', '-q', 'dev');
}
