// Release scripts read tags from GitHub (F9, #37).
// Split out of the old tests/releaseFlow.test.ts (ticket #71) with the tests moved word for word. Requirements:

import { describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { commitFile, git, makeRepo, script } from './releaseFlowHelpers';

// OWNER-APPROVED EXCEPTION to the "do not raise timeouts" testing rule (PR #22, option 1).
// These tests run the real release scripts: each scenario spawns dozens of git/bash/npm processes. That takes ~0.4 s on Linux but 6 to 10 s on the
// Windows CI runner, where starting a process is slow. vitest's 5 s default is a harness setting, not a requirement of the scripts, so the per-test
// limit is raised for THIS FILE ONLY. A hung script is still caught: every spawned process has its own hard timeout (PROCESS_LIMIT_MS) and fails the test.
vi.setConfig({ testTimeout: 120_000 });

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

