import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { friendlyChanges, parseChangelog } from '../src/domain/Changelog';

// Ticket #33, owner request: make the "what's new" list friendly for the people who use the app (not developers).
//   U1  A release can carry a plain-language "What's new for you" section; when present, ONLY that is shown.
//   U2  Otherwise the commit-style lines are cleaned: ticket numbers "(#22)" and prefixes like "fix:" are removed, the first letter is a capital.
//   U3  Developer-only lines (docs:, chore:, test:, ci:, build:, refactor:, dev:, style:) are not shown to users.
//   U4  If nothing user-facing is left, a short friendly sentence is shown instead of an empty list.
//   U5  Parsing is backwards compatible: old entries with plain bullets parse exactly as before.
const entry = (changes: string[], notes?: string[]) => ({ version: '0.4.0', date: '2026-12-20', changes, ...(notes ? { notes } : {}) });

describe('friendly what\'s-new text (#33)', () => {
  it('U1: plain-language notes win over everything else', () => {
    expect(friendlyChanges(entry(['chore: bump things (#9)', 'Fix invoice due dates (#41)'], ['You can now pick a unit from a list.', 'Backups are one file.'])))
      .toEqual(['You can now pick a unit from a list.', 'Backups are one file.']);
  });
  it('U2: ticket numbers and fix:/feat: prefixes are removed and the first letter is a capital', () => {
    expect(friendlyChanges(entry(['Release flow without direct pushes (#22)', 'fix: invoice due dates (#41, #42)', 'feat: add a support screen']))).toEqual([
      'Release flow without direct pushes', 'Invoice due dates', 'Add a support screen',
    ]);
  });
  it('U3: developer-only lines are hidden', () => {
    const lines = ['docs: testing rules', 'chore: add scripts', 'test: more tests', 'ci: pin actions', 'build: node 26', 'refactor: split file', 'dev: helper scripts', 'style: spacing', 'Fix totals'];
    expect(friendlyChanges(entry(lines))).toEqual(['Fix totals']);
  });
  it('U3: a prefix with a scope, like docs(readme):, is also hidden', () => {
    expect(friendlyChanges(entry(['docs(readme): update', 'fix(pdf): header repeats']))).toEqual(['Header repeats']);
  });
  it('U4: when nothing user-facing is left a friendly sentence is shown', () => {
    expect(friendlyChanges(entry(['docs: a', 'chore: b']))).toEqual(['Improvements and fixes behind the scenes to keep things running smoothly.']);
    expect(friendlyChanges(entry([]))).toEqual(['Improvements and fixes behind the scenes to keep things running smoothly.']);
  });
  it('the shipped CHANGELOG.md shows no ticket numbers and no developer prefixes to users', () => {
    const text = readFileSync('CHANGELOG.md', 'utf8');
    for (const e of parseChangelog(text)) for (const line of friendlyChanges(e)) {
      expect(line, `v${e.version}: ${line}`).not.toMatch(/\(#\d+|#\d+\)|^\s*(docs|chore|test|ci|build|refactor|dev|style|fix|feat)(\([^)]*\))?:/i);
    }
  });
});

describe('parsing the "What\'s new for you" section (#33)', () => {
  const text = `# Changelog

## v0.4.0 - 2026-12-20

**What's new for you**

- Pick a unit from a list.
- Backups are one file.

**Technical changes**

- Split the e2e file (#71)

## v0.3.0 - 2026-12-01

- Auto-update (#31)
`;
  it('U1: notes and technical changes are separated', () => {
    const [v4] = parseChangelog(text);
    expect(v4.notes).toEqual(['Pick a unit from a list.', 'Backups are one file.']);
    expect(v4.changes).toEqual(['Split the e2e file (#71)']);
  });
  it('U5: an entry without the section parses exactly as before (no notes field)', () => {
    expect(parseChangelog(text)[1]).toEqual({ version: '0.3.0', date: '2026-12-01', changes: ['Auto-update (#31)'] });
  });
});
