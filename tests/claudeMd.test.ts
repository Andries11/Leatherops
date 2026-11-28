// Requirement under test: GitHub issue on the CLAUDE.md size cap, the owner's rule "NEVER go above 200 [lines], warn me when you do".
//   L1  CLAUDE.md has at most 200 lines. (A hard limit: the build fails above it.)
//   L2  The rule is written inside CLAUDE.md itself, with the 200-line limit and the warning threshold, so every session sees it.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const text = readFileSync('CLAUDE.md', 'utf8').replace(/\r\n/g, '\n');
/** Number of lines as `wc -l` counts them (a trailing newline does not add a line). */
const lineCount = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);

describe('L1 CLAUDE.md never goes above 200 lines', () => {
  it(`has at most 200 lines (it has ${lineCount})`, () => {
    expect(lineCount).toBeLessThanOrEqual(200);
  });
});

describe('L2 the rule is written in CLAUDE.md', () => {
  it('states the 200-line limit, that the owner must be warned, and the earlier warning threshold', () => {
    expect(text).toMatch(/NEVER exceed 200 lines/i);
    expect(text).toMatch(/warn the owner/i);
    expect(text).toMatch(/160 lines/);
  });
});
