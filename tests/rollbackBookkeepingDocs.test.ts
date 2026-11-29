// Ticket #125 (PR #113 review): the reason the rollback script keeps master's bookkeeping files is written down, and matches what the script does.
//   B1 docs/BRANCHING.md explains why the four files are taken from master.
//   B2 The script takes exactly those four files from master (the doc and the script cannot drift apart).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const FILES = ['CHANGELOG.md', 'package.json', 'package-lock.json', '.release-base'];

describe('rollback bookkeeping (#125)', () => {
  it('B1 the documentation gives the reason and names the four files', () => {
    const doc = read('docs/BRANCHING.md');
    expect(doc).toMatch(/Why the rollback script takes four files from `master`/);
    for (const f of FILES) expect(doc).toContain(`\`${f}\``);
    expect(doc).toMatch(/bookkeeping only, never behaviour/);
  });
  it('B2 rollback.sh restores exactly those files from master', () => {
    const m = /for f in ([^;]+); do git checkout -q "\$MASTER" -- "\$f"/.exec(read('scripts/rollback.sh'));
    expect(m, 'the restore loop must exist').not.toBeNull();
    expect(m![1].trim().split(/\s+/).sort()).toEqual([...FILES].sort());
  });
});
