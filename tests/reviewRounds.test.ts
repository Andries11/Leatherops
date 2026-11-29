// Ticket #145: no endless loops between the reviewer (Frenchie) and the assistant (Butcher). Requirements:
//   R1 The round counter reads GitHub (issue comments, review comments, reviews), counts only replies carrying the "Butcher (reply N of L)" marker, and
//      allows another reply only while the count is below the limit (default 3). At the limit it exits 3 and says LIMIT REACHED.
//   R2 Comments that are not Butcher replies (Frenchie's, the owner's, a bare "Butcher" mention) are not counted.
//   R3 Bad input, or GitHub not reachable, is refused (exit 1) and never counts as "allowed".
//   R4 The rules are written down for the reviewer and for the assistant (docs/REVIEWING.md, CLAUDE.md).
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const script = resolve('scripts/dev/review-rounds.sh');
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

/** A fake `gh` that answers the three GitHub calls from fixtures (or fails), so the script is tested without the network. */
function fakeGh(fixture: { issue?: string; review?: string; reviews?: string; fail?: boolean }) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-gh-'));
  const sh = `#!/usr/bin/env bash\n${fixture.fail ? 'exit 1\n' : ''}case "$*" in\n  *issues/*/comments*) cat <<'EOF'\n${fixture.issue ?? ''}\nEOF\n;;\n  *pulls/*/comments*) cat <<'EOF'\n${fixture.review ?? ''}\nEOF\n;;\n  *pulls/*/reviews*) cat <<'EOF'\n${fixture.reviews ?? ''}\nEOF\n;;\nesac\n`;
  writeFileSync(join(dir, 'gh'), sh); chmodSync(join(dir, 'gh'), 0o755);
  return dir;
}
const run = (args: string[], gh: string) => spawnSync('bash', [script, ...args], { encoding: 'utf8', env: { ...process.env, PATH: `${gh}${delimiter}${process.env.PATH}` } });
const reply = (n: number) => `Thanks, fixed in the next commit.\n\n— Butcher (reply ${n} of 3)`;

describe('R1 counting and the limit', () => {
  it('no replies yet: allowed, next is 1 of 3', () => {
    const r = run(['144'], fakeGh({ issue: 'Frenchie: please check line 5' }));
    expect(r.status).toBe(0); expect(r.stdout).toMatch(/replied 0 time\(s\).*Next reply is 1 of 3/);
  });
  it('two replies: still allowed, next is 3 of 3', () => {
    const r = run(['144'], fakeGh({ issue: `${reply(1)}\nFrenchie: more`, review: reply(2) }));
    expect(r.status).toBe(0); expect(r.stdout).toMatch(/replied 2 time\(s\).*Next reply is 3 of 3/);
  });
  it('three replies across issue comments, review comments and reviews: LIMIT REACHED, exit 3', () => {
    const r = run(['144'], fakeGh({ issue: reply(1), review: reply(2), reviews: reply(3) }));
    expect(r.status).toBe(3); expect(r.stdout).toMatch(/LIMIT REACHED/); expect(r.stdout).toMatch(/do not reply again/i);
  });
  it('a custom limit is honoured', () => {
    const r = run(['144', '1'], fakeGh({ issue: reply(1) }));
    expect(r.status).toBe(3);
  });
});

describe('R2 only Butcher replies are counted', () => {
  it('Frenchie, owner and bare mentions do not count', () => {
    const r = run(['144'], fakeGh({ issue: 'Frenchie: Butcher said it was fine\nOwner: ok Butcher\n— Frenchie', review: 'Butcher (reply)', reviews: 'LGTM' }));
    expect(r.status).toBe(0); expect(r.stdout).toMatch(/replied 0 time/);
  });
});

describe('R3 bad input or unreachable GitHub is never "allowed"', () => {
  it.each([[[]], [['abc']], [['144', 'x']]])('refuses %j', args => {
    const r = run(args as string[], fakeGh({})); expect(r.status).toBe(1); expect(r.stderr).toMatch(/Usage/);
  });
  it('GitHub failing means unverified, exit 1', () => {
    const r = run(['144'], fakeGh({ fail: true })); expect(r.status).toBe(1); expect(r.stderr).toMatch(/unverified/i);
  });
});

describe('R4 the rules are written down', () => {
  it('REVIEWING.md has the section, CLAUDE.md the loop guard', () => {
    const doc = read('docs/REVIEWING.md');
    expect(doc).toMatch(/Avoiding endless back-and-forth/); expect(doc).toMatch(/At most 3 replies from Butcher per PR/); expect(doc).toMatch(/never starts a new PR by itself/);
    const claude = read('CLAUDE.md');
    expect(claude).toMatch(/Loop guard/); expect(claude).toContain('scripts/dev/review-rounds.sh'); expect(claude.split('\n').length).toBeLessThanOrEqual(200);
  });
});
