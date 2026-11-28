import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Ticket #71, owner request: separate concerns so the file layout stops causing merge conflicts.
// Rule: end-to-end steps live in ONE FILE PER FEATURE; the runner only composes them; no step file grows into a new monolith.
const STEPS = 'tests/e2e/steps';
const MAX_LINES = 250;
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
// join() uses backslashes on Windows; the checks below talk about forward-slash paths, so normalise them.
const stepFiles = () => readdirSync(STEPS).flatMap(d => readdirSync(join(STEPS, d)).map(f => join(STEPS, d, f).replace(/\\/g, '/')));

describe('e2e file structure (#71)', () => {
  it('the runner e2e.mjs only composes step files: it contains no steps of its own', () => {
    expect(read('tests/e2e/e2e.mjs')).not.toMatch(/\bstep\(/);
  });
  it('every step file is numbered, ends in .mjs and exports a default function', () => {
    const files = stepFiles();
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      expect(f, f).toMatch(/\/\d\d-[a-z0-9-]+\.mjs$/);
      expect(read(f), f).toMatch(/export default async function \(t\)/);
    }
  });
  it('the launches are folders launch1, launch2, launch3 and nothing else', () => {
    expect(readdirSync(STEPS).sort()).toEqual(['launch1', 'launch2', 'launch3']);
  });
  it(`no step file is longer than ${MAX_LINES} lines (split by feature instead)`, () => {
    for (const f of stepFiles()) expect(read(f).split('\n').length, `${f} is too long`).toBeLessThanOrEqual(MAX_LINES);
  });
  it('the shared harness exists and the structure is documented', () => {
    expect(existsSync('tests/e2e/lib/harness.mjs')).toBe(true);
    expect(read('docs/STRUCTURE.md')).toContain('tests/e2e/steps');
    expect(read('CLAUDE.md')).toContain('docs/STRUCTURE.md');
  });
});
