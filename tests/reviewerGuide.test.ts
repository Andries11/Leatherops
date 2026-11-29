// Ticket #143: the reviewer guide for a new reviewer (Frenchie) must stay true. Requirements:
//   V1 docs/REVIEWING.md exists, names the reviewer signature (Frenchie) and the assistant that answers (Butcher), and says what a reviewer is asked to do.
//   V2 Every file path it mentions exists in the repository (a guide that points nowhere misleads a reviewer who has no other context).
//   V3 CLAUDE.md points to it and tells the assistant how to answer (signed Butcher, explain a rule only when really violated).
//   V4 It keeps the rules that matter most (no network except updates, no encryption by decision, decimal-string money, squash-only, test rules).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const guide = read('docs/REVIEWING.md');

describe('reviewer guide (#143)', () => {
  it('V1 names the people and the job', () => {
    expect(guide).toContain('Frenchie'); expect(guide).toContain('Butcher');
    expect(guide).toMatch(/standards and code issues/i);
  });
  it('V2 every path it mentions exists', () => {
    const paths = [...guide.matchAll(/`((?:docs|tests|src|scripts)\/[^`\s]+|README\.md|CLAUDE\.md)`/g)].map(m => m[1]).filter(p => !p.includes('*') && !p.endsWith('/'));
    expect(paths.length).toBeGreaterThan(10);
    const missing = paths.filter(p => !existsSync(p.replace(/,$/, '')));
    expect(missing).toEqual([]);
  });
  it('V3 CLAUDE.md points to it', () => {
    const claude = read('CLAUDE.md');
    expect(claude).toContain('docs/REVIEWING.md'); expect(claude).toMatch(/signed \*\*Butcher\*\*/);
    expect(claude).toMatch(/never call a difference of taste a violation/i);
    expect(claude.split('\n').length).toBeLessThanOrEqual(200);
  });
  it('V4 keeps the key rules', () => {
    for (const phrase of [/No login, no cloud, no network calls/, /Data at rest is not encrypted/, /decimal strings/, /Only squash merges are allowed/, /never changed just to make the code pass/, /VAT/]) expect(guide).toMatch(phrase);
  });
});
