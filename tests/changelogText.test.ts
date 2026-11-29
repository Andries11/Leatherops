// Ticket #147 (Frenchie's review of PR #113, point 3): commit subjects are DATA, never a printf format. Requirements:
//   X1 A commit subject with %, %s, %d, a backslash or a literal \n / \t reaches CHANGELOG.md exactly as written (the script used to turn
//      "Fix 100% discount rounding" into "Fix 100 0iscount rounding" and still exit 0).
//   X2 The layout is unchanged: heading, blank line, the lines, blank line, then the older entries.
//   X3 The first changelog of a repository (no CHANGELOG.md yet) gets the same treatment.
//   X4 (Frenchie's review of #151) The usual path: master ALREADY has a changelog. New awkward subjects are exact and the older entries (including ones with
//      awkward text) stay, in order, below the new one.
//   X5 rollback.sh, whose changelog line was also changed: after releases with awkward subjects, a rollback keeps every older entry literally and adds its own line exactly.
import { describe, expect, it, vi } from 'vitest';
import { commitFile, git, makeRepo, script, show, squashMerge } from './releaseFlowHelpers';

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
    // makeRepo's master has no CHANGELOG.md (nothing to remove), and prepare-release keeps master's changelog only if it exists, so this IS the first-changelog case
    commitFile(w, 'a.txt', 'a\n', 'Fix 100% discount rounding');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '8']).ok).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    const log = show(w, 'origin/8-release-v0.2.0', 'CHANGELOG.md');
    expect(log).toMatch(/^# Changelog\n\n## v0\.2\.0 - [\d-]+\n\n- Fix 100% discount rounding\n\n$/);
  });

  /** Releases 0.2.0 and 0.3.0 with awkward subjects, merged the way GitHub does, so master has a real changelog. */
  function twoReleases() {
    const { w } = makeRepo();
    commitFile(w, 'b.txt', 'b\n', 'Fix 100% discount rounding'); commitFile(w, 'b2.txt', 'b\n', 'Show %s and %d literally');
    expect(script(w, 'prepare-release.sh', ['0.2.0', '2']).ok).toBe(true); squashMerge(w, '2-release-v0.2.0', '0.2.0');
    commitFile(w, 'c.txt', 'c\n', 'Path C:\\new\\table and literal \\n stay'); commitFile(w, 'c2.txt', 'c\n', '100% sure');
    expect(script(w, 'prepare-release.sh', ['0.3.0', '3']).ok).toBe(true); squashMerge(w, '3-release-v0.3.0', '0.3.0');
    return w;
  }

  it('X4 an existing changelog on master: new subjects exact, older entries kept in order', () => {
    const w = twoReleases();
    commitFile(w, 'd.txt', 'd\n', 'Handle 50% off and 100% off'); commitFile(w, 'd2.txt', 'd\n', 'Back\\slash \\t stays');
    const r = script(w, 'prepare-release.sh', ['0.4.0', '4']); expect(r.ok, r.out).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    const log = show(w, 'origin/4-release-v0.4.0', 'CHANGELOG.md');
    expect(log).toContain('- Handle 50% off and 100% off\n'); expect(log).toContain('- Back\\slash \\t stays\n');
    for (const old of ['- Fix 100% discount rounding\n', '- Show %s and %d literally\n', '- Path C:\\new\\table and literal \\n stay\n', '- 100% sure\n']) expect(log, old).toContain(old);
    const order = ['## v0.4.0', '## v0.3.0', '## v0.2.0'].map(h => log.indexOf(h));
    expect(order.every(i => i >= 0) && order[0] < order[1] && order[1] < order[2]).toBe(true);
    expect(log.startsWith('# Changelog\n\n## v0.4.0 - ')).toBe(true);
  });

  it('X5 rollback keeps the older awkward entries literally and adds its own line exactly', () => {
    const w = twoReleases();
    commitFile(w, 'd.txt', 'd\n', 'feat: d'); expect(script(w, 'prepare-release.sh', ['0.4.0', '4']).ok).toBe(true); squashMerge(w, '4-release-v0.4.0', '0.4.0');
    git(w, 'fetch', '-q', 'origin');
    const r = script(w, 'rollback.sh', ['0.3.0', '0.4.1']); expect(r.ok, r.out).toBe(true);
    git(w, 'fetch', '-q', 'origin');
    const log = show(w, 'origin/rollback/v0.3.0-in-v0.4.1', 'CHANGELOG.md');
    expect(log).toMatch(/^# Changelog\n\n## v0\.4\.1 - [\d-]+\n\n- Reverted v0\.3\.0 \(introduced an issue\)\n\n## v0\.4\.0 - /);
    for (const old of ['- Fix 100% discount rounding\n', '- Show %s and %d literally\n', '- Path C:\\new\\table and literal \\n stay\n', '- 100% sure\n']) expect(log, old).toContain(old);
  });
});
