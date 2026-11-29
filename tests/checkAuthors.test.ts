// Ticket #162, owner: "add a check that any issues created was only by you or me, no one else". Requirements:
//   A1 With only the owner account as author of issues, PRs, issue comments and review comments, the check passes (exit 0) and says how many items it looked at.
//   A2 Any other author, in any of those places, makes it exit 3 and print WHO and WHICH item.
//   A3 GitHub not reachable means "unverified" (exit 1), never "ok".
//   A4 The owner login can be given as an argument, and a bad one is refused.
//   A5 It is documented (docs/DEV-SCRIPTS.md).
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const script = resolve('scripts/dev/check-authors.sh');

/** A fake `gh` that answers the three listing calls with "login<TAB>item" lines (or fails). */
function fakeGh(f: { issues?: string[]; comments?: string[]; review?: string[]; fail?: boolean }) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-gh-'));
  const part = (l?: string[]) => (l ?? []).join('\n');
  const sh = `#!/usr/bin/env bash\n${f.fail ? 'exit 1\n' : ''}case "$*" in\n  *issues/comments*) cat <<'EOF'\n${part(f.comments)}\nEOF\n;;\n  *pulls/comments*) cat <<'EOF'\n${part(f.review)}\nEOF\n;;\n  *issues*) cat <<'EOF'\n${part(f.issues)}\nEOF\n;;\nesac\n`;
  writeFileSync(join(dir, 'gh'), sh); chmodSync(join(dir, 'gh'), 0o755);
  return dir;
}
const run = (args: string[], gh: string) => spawnSync('bash', [script, ...args], { encoding: 'utf8', env: { ...process.env, PATH: `${gh}${delimiter}${process.env.PATH}` } });

describe('check-authors.sh (#162)', () => {
  it('A1 only the owner: passes and counts the items', () => {
    const r = run([], fakeGh({ issues: ['Andries11\tissue #1', 'Andries11\tpull request #2'], comments: ['Andries11\tcomment 10'], review: ['Andries11\treview comment 20'] }));
    expect(r.status).toBe(0); expect(r.stdout).toMatch(/OK: 4 item\(s\), all created by Andries11/);
  });
  it.each([
    ['an issue', { issues: ['Andries11\tissue #1', 'stranger\tissue #7'] }, /stranger.*issue #7/],
    ['an issue comment', { comments: ['mallory\tcomment 99'] }, /mallory.*comment 99/],
    ['a review comment', { review: ['dependabot[bot]\treview comment 5'] }, /dependabot\[bot\].*review comment 5/],
  ])('A2 another author in %s: exit 3 and says who and where', (_n, fixture, expected) => {
    const r = run([], fakeGh(fixture));
    expect(r.status).toBe(3); expect(r.stdout).toMatch(/NOT CREATED BY THE OWNER/); expect(r.stdout).toMatch(expected);
  });
  it('A3 GitHub unreachable is unverified, exit 1', () => {
    const r = run([], fakeGh({ fail: true })); expect(r.status).toBe(1); expect(r.stderr).toMatch(/unverified/i);
  });
  it('A4 a custom owner login is honoured; a bad one is refused', () => {
    const gh = fakeGh({ issues: ['someoneelse\tissue #1'] });
    expect(run(['someoneelse'], gh).status).toBe(0);
    const bad = run(['bad login; rm'], gh); expect(bad.status).toBe(1); expect(bad.stderr).toMatch(/Usage/);
  });
  it('A5 documented', () => { expect(readFileSync('docs/DEV-SCRIPTS.md', 'utf8')).toContain('scripts/dev/check-authors.sh'); });
});
