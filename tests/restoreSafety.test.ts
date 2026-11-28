import { describe, it, expect, vi } from 'vitest';
import BetterSqlite3 from 'better-sqlite3';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from '../src/infra/Database';
import { BackupService } from '../src/infra/BackupService';
import { Logger } from '../src/infra/Logger';
import { MIGRATIONS } from '../src/infra/migrations';
import { tempDir } from './helpers';

// Review of PR #61 (ticket #80): restoring a backup must never leave the live database replaced with something the app cannot open.
//   R1  A backup is proven to open with THIS app's migrations (on a throwaway copy) BEFORE the live database is touched.
//   R2  If it cannot, the restore is refused with a clear message and the live data is exactly as it was.
//   R3  A normal restore still works and leaves no half-copied file behind.
//   R4  If opening the restored file fails anyway, the safety copy taken before the restore is put back.
function setup(customers: string[]) {
  const dir = tempDir();
  const db = new Database(join(dir, 'live.sqlite')); db.open();
  const add = (name: string) => db.raw.prepare("INSERT INTO customer (name, createdDate, updatedDate) VALUES (?, 'd', 'd')").run(name);
  customers.forEach(add);
  return { dir, db, add, service: new BackupService(db, new Logger(null)) };
}
const names = (db: Database) => (db.raw.prepare('SELECT name FROM customer ORDER BY id').all() as { name: string }[]).map(r => r.name);

/** Looks fine to the old checks (right tables, intact, version not newer) but migration 1 would fail on it: user_version is 0 yet the tables exist. */
function unopenableBackup(): string {
  const file = join(tempDir(), 'unopenable.sqlite');
  const raw = new BetterSqlite3(file); raw.exec(MIGRATIONS[0].sql); raw.pragma('user_version = 0'); raw.close();
  return file;
}

describe('restore safety (#80)', () => {
  it('R1/R2: a backup this app cannot open is refused and the live data is untouched', async () => {
    const { db, service } = setup(['Keep Me']);
    service.validateBackup(unopenableBackup());                       // the old checks alone would accept it
    await expect(service.restoreBackup(unopenableBackup())).rejects.toThrow(/could not be opened|cannot be restored|not a valid/i);
    expect(names(db)).toEqual(['Keep Me']);                           // still usable, still the original data
    db.close();
  });

  it('R3: a normal restore replaces the data and leaves no half-copied file', async () => {
    const { dir, db, add, service } = setup(['A']);
    const backup = join(tempDir(), 'good.sqlite');
    await service.createBackup(backup);
    add('B');
    expect(names(db)).toEqual(['A', 'B']);
    await service.restoreBackup(backup);
    expect(names(db)).toEqual(['A']);
    expect(readdirSync(dir).filter(f => f.endsWith('.restoring'))).toEqual([]);
    db.close();
  });

  it('R4: if opening the restored file fails anyway, the safety copy is put back and the error is clear', async () => {
    const { db, add, service } = setup(['A']);
    const backup = join(tempDir(), 'good.sqlite');
    await service.createBackup(backup);
    add('B');                                                         // the data at the moment of restoring
    const realOpen = db.open.bind(db); let calls = 0;
    vi.spyOn(db, 'open').mockImplementation(() => { if (++calls === 1) throw new Error('simulated failure opening the restored file'); realOpen(); });
    await expect(service.restoreBackup(backup)).rejects.toThrow(/previous data was put back/i);
    expect(names(db)).toEqual(['A', 'B']);                            // exactly what was there before the restore
    db.close();
  });
});
