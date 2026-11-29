// Ticket #122 (PR #113 review): generated test output must not be committed. It held machine paths and is rebuilt on every run.
//   G1 Nothing under smoke-results/ is tracked by git, and the ignore rule for it is present.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

describe('generated files stay out of the repository (#122)', () => {
  it('G1 smoke-results/ is ignored and nothing in it is tracked', () => {
    expect(readFileSync('.gitignore', 'utf8')).toMatch(/^smoke-results\/$/m);
    const tracked = execFileSync('git', ['ls-files', 'smoke-results'], { encoding: 'utf8' }).trim();
    expect(tracked).toBe('');
  });
});
