// Ticket #97 "Local diagnostics log". Requirements under test (numbers = acceptance criteria in the ticket):
//   1 Redaction: no customer name, email, phone, bank account, notes or Windows user folder reaches a log line.
//   2 Rotation: at most 5 files, newest intact, oldest removed, no exception.
//   3 The logger never throws (unwritable folder).
//   4 Clean-exit marker: a crash is reported at the next start, a clean quit is not.
//   6 Every ERROR line carries the last <= 30 breadcrumbs.
//  10 Logging 1000 events takes under 100 ms.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/infra/Logger';
import { RunMarker } from '../src/infra/RunMarker';
import { redactText } from '../src/infra/LogRedactor';

const dir = () => mkdtempSync(join(tmpdir(), 'diag-'));
const lines = (f: string) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

describe('1 redaction', () => {
  it('keeps personal data out of the file', () => {
    const d = dir(); const log = new Logger(join(d, 'app.log'), { version: '9.9.9' });
    log.warn('saving customer', {
      customerName: 'Thandi Nkosi', email: 'thandi@example.com', phone: '082 555 1234', bankAccount: '1234567890', notes: 'owes us money',
      path: 'C:\\Users\\Andries\\Documents\\x.pdf', nested: { address: '12 Long Street', ok: 'fine' },
    });
    log.error('boom with thandi@example.com and 0825551234', new Error('failed for C:\\Users\\Andries\\a.sqlite'));
    log.flush();
    const text = readFileSync(join(d, 'app.log'), 'utf8');
    for (const secret of ['Thandi', 'thandi@example.com', '555 1234', '0825551234', '1234567890', 'owes us', 'Andries', 'Long Street']) expect(text).not.toContain(secret);
    expect(text).toContain('fine');
    expect(text).toContain('"v":"9.9.9"');
  });
  it('masks emails, long numbers and home folders in text, and cuts long text', () => {
    expect(redactText('mail a@b.co now')).toBe('mail [email] now');
    expect(redactText('call 0825551234')).toBe('call [number]');
    expect(redactText('/home/andries/x')).toBe('~/x');
    expect(redactText('x'.repeat(500)).length).toBeLessThan(320);
    expect(redactText('QUO-0042 is fine')).toBe('QUO-0042 is fine');
  });
});

describe('2 rotation', () => {
  it('never keeps more than 5 files and keeps the newest line', () => {
    const d = dir(); const log = new Logger(join(d, 'app.log'), { maxBytes: 2000, maxFiles: 5 });
    for (let i = 0; i < 400; i++) log.warn(`line ${i}`);
    log.flush();
    const files = readdirSync(d).filter(f => f.endsWith('.log'));
    expect(files.length).toBeLessThanOrEqual(5);
    expect(log.files().length).toBe(files.length);
    expect(lines(join(d, 'app.log')).at(-1).message).toBe('line 399');
  });
});

describe('3 never throws', () => {
  it('survives a path that cannot be written', () => {
    const d = dir(); writeFileSync(join(d, 'blocker'), 'x');           // a FILE where a folder is needed
    const log = new Logger(join(d, 'blocker', 'app.log'));
    expect(() => { log.info('a'); log.warn('b'); log.error('c', new Error('x')); log.event('e'); log.flush(); }).not.toThrow();
  });
});

describe('4 clean-exit marker', () => {
  it('reports a crash only when the marker was left behind', () => {
    const f = join(dir(), 'run.marker');
    expect(new RunMarker(f).begin()).toBe(false);          // first start
    expect(new RunMarker(f).begin()).toBe(true);           // previous run never called end()
    const m = new RunMarker(f); m.begin(); m.end();
    expect(new RunMarker(f).begin()).toBe(false);          // clean quit
  });
});

describe('6 breadcrumbs', () => {
  it('attaches at most the last 30 events to an error', () => {
    const d = dir(); const log = new Logger(join(d, 'app.log'));
    for (let i = 0; i < 45; i++) log.event(`nav:screen${i}`);
    log.error('failed', new Error('x'));
    const err = lines(join(d, 'app.log')).find(l => l.level === 'ERROR');
    expect(err.breadcrumbs).toHaveLength(30);
    expect(err.breadcrumbs.at(-1).event).toBe('nav:screen44');
    expect(err.breadcrumbs[0].event).toBe('nav:screen15');
  });
});

describe('10 performance', () => {
  it('logs 1000 events in under 100 ms', () => {
    const log = new Logger(join(dir(), 'app.log'));
    const t = performance.now();
    for (let i = 0; i < 1000; i++) log.event(`action:Service.method${i % 5}`);
    log.flush();
    expect(performance.now() - t).toBeLessThan(100);
  });
});
