// Ticket #147 (Frenchie's review of PR #113, point 3): commit subjects are DATA, never a printf format. Requirements:
//   X1 A commit subject with %, %s, %d, a backslash or a literal \n / \t reaches CHANGELOG.md exactly as written (the script used to turn
//      "Fix 100% discount rounding" into "Fix 100 0iscount rounding" and still exit 0).
//   X2 The layout is unchanged: heading, blank line, the lines, blank line, then the older entries.
//   X3 The first changelog of a repository (no CHANGELOG.md yet) gets the same treatment.
import { describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { commitFile, git, makeRepo, script, show } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1), as in the other release-script test files:
// these tests run the real release scripts, which spawn many git/bash processes (slow on the Windows runner). Raised for THIS FILE ONLY.
vi.setConfig({ testTimeout: 120_000 });

const SUBJECTS = ['Fix 100% discount rounding', 'Show %s and %d and %% literally', 'Windows path C:\\new\\table stays', 'Literal backslash-n \\n and \\t stay', 'Quote "double" and \'single\' marks'];

describe('commit subjects reach the changelog exactly as written (#147)', () => {
  it('X1/X2 every awkward subject is kept, in the usual layout', () => {
    const { w } = makeRepo();
    SUBJECTS.forEach((s, i) => commitFile(w, `f${i}.txt`, `${i}\n`, s));
    const r = script(w, 'prepare-release.sh', ['0.2.0', '7']); expect(r.ok, r.out).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    const log = show(w, 'origin/7-release-v0.2.0', 'CHANGELOG.md');
    for (const s of SUBJECTS) expect(log, s).toContain(`- ${s}\n`);
    expect(log).toMatch(/^# Changelog\n\n## v0\.2\.0 - [\d-]+\n\n(- .+\n)+\n/);        // heading, blank, lines, blank
  });

  it('X3 the very first changelog is built the same way', () => {
    const { w } = makeRepo();
    // makeRepo's master has no CHANGELOG.md, and prepare-release keeps master's changelog only if it exists, so this IS the first-changelog case
    commitFile(w, 'a.txt', 'a\n', 'Fix 100% discount rounding');
    rmSync(join(w, 'CHANGELOG.md'), { force: true });
    expect(script(w, 'prepare-release.sh', ['0.2.0', '8']).ok).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    const log = show(w, 'origin/8-release-v0.2.0', 'CHANGELOG.md');
    expect(log).toMatch(/^# Changelog\n\n## v0\.2\.0 - [\d-]+\n\n- Fix 100% discount rounding\n\n$/);
  });
});
