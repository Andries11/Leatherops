// Ticket #99: `npm run logs:summary` digests an exported diagnostics file. Requirements:
//   S1 errors are grouped with counts, most frequent first, and show the actions taken just before
//   S2 a crash note is reported; slow calls are listed slowest first
//   S3 the report covers only the FULL LOG part (the copy of errors at the top must not double the counts)
//   S4 an empty or unreadable file gives a plain message, not a crash
import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/infra/Logger';
import { DiagnosticsService } from '../src/infra/DiagnosticsService';
import { summarize } from '../scripts/dev/log-summary.mjs';

const bundle = () => {
  const log = new Logger(join(mkdtempSync(join(tmpdir(), 'sum-')), 'app.log'), { version: '1.0.0' });
  const svc = new DiagnosticsService(log, () => ({ appVersion: '1.0.0', os: 'test', schemaVersion: 7, databaseBytes: 10, diskFreeBytes: 20 }));
  log.warn('previous run did not exit cleanly (crash, power cut or forced close)');
  svc.recordEvent({ type: 'nav', name: 'quotes' }); svc.recordEvent({ type: 'action', name: 'QuoteService.issue' });
  log.error('unexpected error in QuoteService.issue', new Error('disk full')); log.error('unexpected error in QuoteService.issue', new Error('disk full'));
  log.error('backup failed', new Error('locked'));
  log.warn('slow call', { call: 'QuoteService.search', ms: 900 }); log.warn('slow call', { call: 'ProductService.search', ms: 1500 });
  return svc.buildBundle();
};

describe('logs:summary (#99)', () => {
  it('S1 groups errors with counts and shows what happened just before', () => {
    const r = summarize(bundle());
    expect(r).toContain('2x unexpected error in QuoteService.issue - disk full');
    expect(r).toContain('1x backup failed - locked');
    expect(r.indexOf('2x unexpected')).toBeLessThan(r.indexOf('1x backup'));
    expect(r).toContain('nav:quotes > action:QuoteService.issue');
  });
  it('S2 reports the crash note and the slowest calls first', () => {
    const r = summarize(bundle());
    expect(r).toContain('CRASHES: 1');
    expect(r).toMatch(/SLOWEST CALLS: ProductService\.search 1500ms, QuoteService\.search 900ms/);
  });
  it('S3 counts each line once even though the bundle repeats errors at the top', () => {
    expect(summarize(bundle())).toMatch(/\b8 lines/);      // worked out by hand: 1 crash warning + 2 events + 3 errors + 2 slow-call warnings
  });
  it('S4 survives an empty or unreadable file', () => {
    expect(summarize('')).toContain('No log lines found.');
    expect(summarize('{not json\nhello')).toContain('No log lines found.');
  });
});
