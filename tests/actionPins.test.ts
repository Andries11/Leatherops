// Requirements under test: GitHub issue #9 "Pin GitHub Actions to immutable commit SHAs" and the review comments on PR #11:
//   P1  Every third-party action is pinned to a full, LOWERCASE 40-hex commit SHA (uppercase is not accepted: GitHub SHAs are lowercase).
//   P2  The version in the trailing comment must be the EXACT tag that points at the pinned commit. A dependency update that changes the SHA
//       but leaves an old comment must be caught (without a hard-coded allowlist that would break every Dependabot PR).
//   P3  The pinned SHA must be the COMMIT the tag resolves to, not an annotated tag object that merely looks like a SHA.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePins, verifyPins, TagResolver } from '../scripts/lib/actionPins';

const COMMIT_A = 'a'.repeat(40), COMMIT_B = 'b'.repeat(40), TAG_OBJECT = 'c'.repeat(40);

/** A fake "GitHub": repo@tag -> the commit that tag points at (annotated tags are already peeled to their commit). */
const github = (tags: Record<string, string>): TagResolver => (repo, tag) => tags[`${repo}@${tag}`] ?? null;
const check = (usesLine: string, tags: Record<string, string>) => verifyPins(parsePins(`steps:\n  ${usesLine}\n`, 'w.yml'), github(tags));

describe('P1 pin format', () => {
  it('accepts a lowercase 40-hex SHA with an exact version comment that matches', () => {
    expect(check(`- uses: actions/checkout@${COMMIT_A} # v7.0.1`, { 'actions/checkout@v7.0.1': COMMIT_A })).toEqual([]);
  });
  it.each([
    ['a mutable tag', 'actions/checkout@v7 # v7.0.1'],
    ['a branch', 'actions/checkout@main # v7.0.1'],
    ['a short SHA', `actions/checkout@${'a'.repeat(7)} # v7.0.1`],
    ['an UPPERCASE SHA (stricter than the reviewer\'s proposed [0-9a-fA-F])', `actions/checkout@${'A'.repeat(40)} # v7.0.1`],
    ['a 41-character SHA', `actions/checkout@${'a'.repeat(41)} # v7.0.1`],
  ])('rejects %s', (_n, uses) => {
    const errors = check(`- uses: ${uses}`, { 'actions/checkout@v7.0.1': COMMIT_A });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/full lowercase 40-character commit SHA/);
  });
});

describe('P2 the version comment must be the exact tag of the pinned commit', () => {
  const tags = { 'actions/checkout@v7.0.1': COMMIT_A, 'actions/checkout@v7.0.2': COMMIT_B };

  it('REVIEW SCENARIO: SHA updated to the newer release but the old comment left behind is rejected', () => {
    const errors = check(`- uses: actions/checkout@${COMMIT_B} # v7.0.1`, tags);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('v7.0.1');
    expect(errors[0]).toContain(COMMIT_A);   // says where the claimed tag really points
    expect(errors[0]).toContain(COMMIT_B);   // and what is actually pinned
  });
  it('the same update done correctly (SHA and comment both new) passes: exactly what Dependabot produces', () => {
    expect(check(`- uses: actions/checkout@${COMMIT_B} # v7.0.2`, tags)).toEqual([]);
  });
  it('rejects a comment that is not an exact version (a major tag like "v7" is mutable and proves nothing)', () => {
    expect(check(`- uses: actions/checkout@${COMMIT_A} # v7`, tags)[0]).toMatch(/exact version/);
  });
  it('rejects a missing comment', () => {
    expect(check(`- uses: actions/checkout@${COMMIT_A}`, tags)[0]).toMatch(/exact version/);
  });
  it('rejects a version tag that does not exist in the action repository', () => {
    expect(check(`- uses: actions/checkout@${COMMIT_A} # v9.9.9`, tags)[0]).toMatch(/not found/);
  });
  it('only the first word of the comment is the version, so extra text after it is allowed', () => {
    expect(check(`- uses: actions/checkout@${COMMIT_A} # v7.0.1 (security fix)`, tags)).toEqual([]);
  });
});

describe('P3 the pinned SHA must be the commit, not an annotated tag object', () => {
  it('pinning the tag object SHA instead of the peeled commit is rejected, with a hint', () => {
    // The resolver returns the COMMIT; the tag object SHA is what `git ls-remote refs/tags/v3.0.4` shows without ^{}.
    const errors = check(`- uses: softprops/action-gh-release@${TAG_OBJECT} # v3.0.4`, { 'softprops/action-gh-release@v3.0.4': COMMIT_A });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/commit/);
    expect(errors[0]).toMatch(/annotated tag object/);
  });
  it('pinning the peeled commit passes', () => {
    expect(check(`- uses: softprops/action-gh-release@${COMMIT_A} # v3.0.4`, { 'softprops/action-gh-release@v3.0.4': COMMIT_A })).toEqual([]);
  });
});

describe('parsing', () => {
  it('ignores local reusable workflows (./...) and non-uses lines', () => {
    const text = `jobs:\n  a:\n    uses: ./.github/workflows/installer.yml\n    with:\n      uses-something: x\n`;
    expect(parsePins(text, 'w.yml')).toEqual([]);
  });
  it('handles actions in a subdirectory (owner/repo/path@sha) by checking tags on owner/repo', () => {
    const errors = check(`- uses: github/codeql-action/analyze@${COMMIT_A} # v3.1.0`, { 'github/codeql-action@v3.1.0': COMMIT_A });
    expect(errors).toEqual([]);
  });
  it('reads Windows (CRLF) files the same as Unix files', () => {
    const lf = `steps:\n  - uses: actions/checkout@${COMMIT_A} # v7.0.1\n`;
    expect(parsePins(lf.replace(/\n/g, '\r\n'), 'w.yml')).toEqual(parsePins(lf, 'w.yml'));
    expect(parsePins(lf, 'w.yml')).toHaveLength(1);
  });
  it('reports the file and line of every problem', () => {
    const [e] = verifyPins(parsePins(`a: 1\nsteps:\n  - uses: actions/checkout@v7\n`, 'ci.yml'), github({}));
    expect(e).toMatch(/^ci\.yml:3:/);
  });
});

describe('this repository\'s real workflows (offline checks; the network check runs in CI via npm run verify:pins)', () => {
  const dir = '.github/workflows';
  const pins = readdirSync(dir).filter(f => f.endsWith('.yml')).flatMap(f => parsePins(readFileSync(join(dir, f), 'utf8'), f));
  it('finds the four third-party actions, each with an exact version comment', () => {
    expect([...new Set(pins.map(p => p.repo))].sort()).toEqual(['actions/checkout', 'actions/setup-node', 'actions/upload-artifact', 'softprops/action-gh-release']);
    for (const p of pins) expect(p.version, `${p.file}:${p.line}`).toMatch(/^v\d+\.\d+\.\d+$/);
  });
  it('every pin is a lowercase 40-hex SHA', () => { for (const p of pins) expect(p.ref, `${p.file}:${p.line}`).toMatch(/^[0-9a-f]{40}$/); });
});
