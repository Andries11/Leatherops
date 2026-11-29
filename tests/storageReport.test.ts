// Ticket #165: runaway files must be visible, because logging and backups are local and nobody hosts them. Requirements:
//   S1 The report gives the size of the database file, the log folder and the Backups folder (all files, including sub-folders).
//   S2 A missing folder or file is 0 bytes (or "not set" for the Backups folder), never an error.
//   S3 A link inside a folder is not followed, so a link can never make the report walk (or count) somewhere else.
//   S4 Above a warning limit the report says so in plain words, naming the thing and its size and what the user can do; below the limits there are no warnings.
//   S5 The Diagnostics service exposes it through the allowlisted call `DiagnosticsService.storage`, and the real container wires the real folders.
//   S6 Nothing here is personal: only sizes and fixed words.
import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_LIMITS, StorageReport } from '../src/infra/StorageReport';
import { readFileSync } from 'node:fs';
import { DiagnosticsService } from '../src/infra/DiagnosticsService';
import { Logger } from '../src/infra/Logger';
import { IpcRouter } from '../src/main/IpcRouter';
import { IPC_ALLOWLIST } from '../src/main/ipcAllowlist';
import { memoryApp } from './helpers';

const MB = 1024 * 1024;
const LIMITS = { warnDatabaseMB: 500, warnLogsMB: 6, warnBackupsMB: 2048 };
const mk = () => mkdtempSync(join(tmpdir(), 'stor-'));
const file = (p: string, bytes: number) => writeFileSync(p, Buffer.alloc(bytes));

describe('S1/S2 sizes', () => {
  it('adds up files and sub-folders; missing things are 0 or not set', () => {
    const r = mk(); file(join(r, 'db.sqlite'), 1000);
    mkdirSync(join(r, 'logs', 'old'), { recursive: true }); file(join(r, 'logs', 'app.log'), 300); file(join(r, 'logs', 'old', 'a.log'), 200);
    mkdirSync(join(r, 'backups')); file(join(r, 'backups', 'b1.sqlite'), 5000);
    const s = new StorageReport({ databaseFile: join(r, 'db.sqlite'), logsDir: join(r, 'logs'), backupsDir: join(r, 'backups') }, LIMITS).measure();
    expect(s).toMatchObject({ databaseBytes: 1000, logsBytes: 500, backupsBytes: 5000, warnings: [] });
    const none = new StorageReport({ databaseFile: join(r, 'nope.sqlite'), logsDir: join(r, 'nologs'), backupsDir: null }, LIMITS).measure();
    expect(none).toMatchObject({ databaseBytes: 0, logsBytes: 0, backupsBytes: null, warnings: [] });
  });
});

describe('S3 links are not followed', () => {
  it('a link inside the logs folder does not add (or delete, or walk) what it points at', () => {
    const r = mk(); const outside = join(r, 'outside'); mkdirSync(outside); file(join(outside, 'huge.bin'), 9000);
    mkdirSync(join(r, 'logs')); file(join(r, 'logs', 'app.log'), 100); symlinkSync(outside, join(r, 'logs', 'escape'), 'junction');
    const s = new StorageReport({ databaseFile: join(r, 'x'), logsDir: join(r, 'logs'), backupsDir: null }, LIMITS).measure();
    expect(s.logsBytes).toBeLessThan(9000);
  });
});

describe('S4 warnings', () => {
  it('says plainly what is big, how big, and what to do; nothing below the limits', () => {
    const r = mk(); file(join(r, 'db.sqlite'), 600 * MB / 100);                       // 6 MB database
    const lim = { warnDatabaseMB: 5, warnLogsMB: 0.0001, warnBackupsMB: 0.0001 };
    mkdirSync(join(r, 'logs')); file(join(r, 'logs', 'app.log'), 2000); mkdirSync(join(r, 'backups')); file(join(r, 'backups', 'b.sqlite'), 2000);
    const w = new StorageReport({ databaseFile: join(r, 'db.sqlite'), logsDir: join(r, 'logs'), backupsDir: join(r, 'backups') }, lim).measure().warnings.join('\n');
    expect(w).toMatch(/database is 6\.0 MB/i); expect(w).toMatch(/log files? .* Clear log/i); expect(w).toMatch(/Backups folder .* delete old backups/i);
    expect(new StorageReport({ databaseFile: join(r, 'db.sqlite'), logsDir: join(r, 'logs'), backupsDir: join(r, 'backups') }, LIMITS).measure().warnings).toEqual([]);
  });
});

describe('S5 through the service, the router and the real container', () => {
  it('DiagnosticsService.storage returns the report, and the router allows it', async () => {
    const svc = new DiagnosticsService(new Logger(null), () => ({}), Date.now, () => ({ databaseBytes: 1, logsBytes: 2, backupsBytes: null, warnings: [] }));
    expect(svc.storage()).toEqual({ databaseBytes: 1, logsBytes: 2, backupsBytes: null, warnings: [] });
    expect(IPC_ALLOWLIST.DiagnosticsService).toContain('storage');
    const app = memoryApp();
    expect(await new IpcRouter(app.ipcServices, IPC_ALLOWLIST, new Logger(null)).dispatch('DiagnosticsService', 'storage', [])).toMatchObject({ ok: true, value: { warnings: [] } });
  });
  it('S6 the report carries only numbers and fixed words', () => {
    const r = mk(); file(join(r, 'Thandi Nkosi quotes.sqlite'), 10);
    const s = new StorageReport({ databaseFile: join(r, 'Thandi Nkosi quotes.sqlite'), logsDir: join(r, 'l'), backupsDir: null }, { warnDatabaseMB: 0.000001, warnLogsMB: 6, warnBackupsMB: 2048 }).measure();
    expect(JSON.stringify(s)).not.toMatch(/Thandi|Nkosi|quotes\.sqlite/);
  });
});

describe('the app copy of the limits equals docs/bloat-budgets.json', () => {
  it('stays in step', () => {
    const b = JSON.parse(readFileSync('docs/bloat-budgets.json', 'utf8')) as { runtime: Record<string, number> };
    expect(DEFAULT_LIMITS).toEqual({ warnDatabaseMB: b.runtime.warnDatabaseMB, warnLogsMB: b.runtime.warnLogsMB, warnBackupsMB: b.runtime.warnBackupsMB });
  });
});
