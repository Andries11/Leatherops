// Ticket #165 (runaway log files): logging is local, nobody hosts it, so a runaway log must be impossible. Requirement:
//   G1 With the app's real settings (5 files of 1 MB), writing an enormous amount of log text leaves at most 5 files and at most the cap in total (plus one line),
//      and the newest line is intact. Warnings and errors are included (they are written at once, not batched).
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/infra/Logger';
const budgets = JSON.parse(readFileSync('docs/bloat-budgets.json', 'utf8')) as { runtime: { logFilesMaxMB: number } };

describe('log growth is capped (#165)', () => {
  it('G1 about 20 MB of log text leaves at most 5 files and about 5 MB', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grow-')); const f = join(dir, 'app.log');
    const log = new Logger(f);                                                    // the real defaults: 1 MB x 5 files
    const filler = 'x'.repeat(180);
    for (let i = 0; i < 40_000; i++) { if (i % 10 === 0) log.warn(`warning ${i}`, { filler }); else log.event(`action:Service.method${i % 7}`, { filler }); }
    log.error('the last line', new Error('end')); log.flush();
    const files = readdirSync(dir).filter(n => n.endsWith('.log'));
    const total = files.reduce((n, name) => n + statSync(join(dir, name)).size, 0);
    expect(files.length).toBeLessThanOrEqual(5);
    expect(total).toBeLessThanOrEqual(budgets.runtime.logFilesMaxMB * 1024 * 1024 + 4096);
    const last = readFileSync(f, 'utf8').trim().split('\n').pop()!;
    expect((JSON.parse(last) as { message: string }).message).toBe('the last line');
  }, 60_000);
});
