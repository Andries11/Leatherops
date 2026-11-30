// Ticket #124 (PR #113 review): the release gate must not trust a tag NAME alone. Requirements:
//   G1 The latest release tag must point at a commit that is on master. A tag on some other commit makes the gate refuse (fail closed).
//   G2 If the gate cannot check that (the tag's commit or master is not in this clone), it refuses with "unverified" instead of passing.
//   G3 A normal release still passes, and the message is unchanged.
import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitFile, git, makeRepo, run, script, squashMerge } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1), as in the other release-script test files:
// these tests run the real release scripts, which spawn many git/bash processes (slow on the Windows runner). Raised for THIS FILE ONLY.
vi.setConfig({ testTimeout: 120_000 });

describe('release gate checks where the latest tag points (#124)', () => {
  it('G3 a normal release passes', () => {
    const { w } = makeRepo(); commitFile(w, 'a.txt', 'one\n', 'feat: one');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '14']).ok).toBe(true); git(w, 'checkout', '-q', '14-release-v0.2.0');
    expect(script(w, 'check-release.sh', []).out.trim()).toBe('Release check OK: v0.2.0 (previous: v0.1.0)');
  });

  it('G1 a latest tag on a commit that is NOT on master is refused', () => {
    const { w } = makeRepo();
    commitFile(w, 'a.txt', 'one\n', 'feat: one'); expect(script(w, 'prepare-release.sh', ['0.2.0', '2']).ok).toBe(true); squashMerge(w, '2-release-v0.2.0', '0.2.0');
    commitFile(w, 'c.txt', 'three\n', 'feat: three'); expect(script(w, 'prepare-release.sh', ['0.4.0', '4']).ok).toBe(true);   // release branch made while all is well
    // then a stray newer tag appears on a dev-only commit (never merged to master)
    git(w, 'checkout', '-q', 'dev'); commitFile(w, 'b.txt', 'two\n', 'feat: two'); git(w, 'tag', '-a', 'v0.3.0', '-m', 'stray'); git(w, 'push', '-q', 'origin', 'v0.3.0');
    git(w, 'checkout', '-q', '4-release-v0.4.0'); git(w, 'fetch', '-q', 'origin');
    const gate = script(w, 'check-release.sh', []);
    expect(gate.ok, gate.out).toBe(false);
    expect(gate.out).toMatch(/v0\.3\.0[\s\S]*not on master/i);
    // and preparing a release while that stray tag exists is refused by the same gate
    git(w, 'checkout', '-q', 'dev'); commitFile(w, 'd.txt', 'four\n', 'feat: four');
    const again = script(w, 'prepare-release.sh', ['0.5.0', '5']);
    expect(again.ok, again.out).toBe(false); expect(again.out).toMatch(/not on master/i);
  });

  it('G2 when the tag\'s commit or master is not in this clone, the gate refuses as unverified', () => {
    const { dir, w } = makeRepo();
    commitFile(w, 'a.txt', 'one\n', 'feat: one'); expect(script(w, 'prepare-release.sh', ['0.2.0', '2']).ok).toBe(true); squashMerge(w, '2-release-v0.2.0', '0.2.0');
    commitFile(w, 'b.txt', 'two\n', 'feat: two'); expect(script(w, 'prepare-release.sh', ['0.3.0', '3']).ok).toBe(true);
    const shallow = join(mkdtempSync(join(tmpdir(), 'lq-shallow-')), 'clone');
    run(dir, 'git', ['clone', '-q', '--depth', '1', '--no-tags', '--branch', '3-release-v0.3.0', `file://${join(dir, 'remote.git')}`, shallow]);
    const gate = script(shallow, 'check-release.sh', []);
    expect(gate.ok, gate.out).toBe(false);
    expect(gate.out).toMatch(/unverified/i);
  });
});
