// Ticket #116 (PR #113 review): the pre-restore safety copy is the only way back, so it must be checked BEFORE anything live is touched,
// and the live database must be reopened even if putting the safety copy back goes wrong. Requirements:
//   C1 A safety copy that is damaged or not a valid backup stops the restore BEFORE the live database is closed or changed; the data is exactly as it was.
//   C2 If opening the restored file fails AND the first attempt to open the put-back copy also fails, the app still tries once more to reopen the live
//      database; if that works the data is back and the error says the restore did not happen.
//   C3 If the live database cannot be reopened at all, the error names where the safety copy is, so nothing is lost silently.
//   C4 A successful put-back leaves no half-written helper file behind.
import { describe, it, expect, vi } from 'vitest';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from '../src/infra/Database';
import { BackupService } from '../src/infra/BackupService';
import { Logger } from '../src/infra/Logger';
import { tempDir } from './helpers';

function setup(customers: string[]) {
  const dir = tempDir();
  const db = new Database(join(dir, 'live.sqlite')); db.open();
  const add = (name: string) => db.raw.prepare("INSERT INTO customer (name, createdDate, updatedDate) VALUES (?, 'd', 'd')").run(name);
  customers.forEach(add);
  return { dir, db, add, service: new BackupService(db, new Logger(null)) };
}
const names = (db: Database) => (db.raw.prepare('SELECT name FROM customer ORDER BY id').all() as { name: string }[]).map(r => r.name);
const SAFETY = '.before-restore.bak';

describe('C1 a bad safety copy stops the restore before anything live changes', () => {
  it.each([['garbage bytes', 'this is not a database'], ['an empty file', '']])('%s', async (_n, content) => {
    const { db, add, service } = setup(['A']);
    const backup = join(tempDir(), 'good.sqlite'); await service.createBackup(backup);
    add('B');
    const real = service.createBackup.bind(service);
    vi.spyOn(service, 'createBackup').mockImplementation(async dest => { if (dest.endsWith(SAFETY)) writeFileSync(dest, content); else await real(dest); });
    const closeSpy = vi.spyOn(db, 'close');
    await expect(service.restoreBackup(backup)).rejects.toThrow(/nothing was changed/i);
    expect(closeSpy).not.toHaveBeenCalled();                            // the live database was never closed
    expect(names(db)).toEqual(['A', 'B']);                              // and is exactly as it was, still open
    db.close();
  });
});

describe('C2/C3 the live database is reopened even when putting the safety copy back goes wrong', () => {
  it('C2 a failed first reopen of the put-back copy is retried, and the data is back', async () => {
    const { db, add, service } = setup(['A']);
    const backup = join(tempDir(), 'good.sqlite'); await service.createBackup(backup);
    add('B');
    const realOpen = db.open.bind(db); let calls = 0;
    vi.spyOn(db, 'open').mockImplementation(() => { if (++calls <= 2) throw new Error(`simulated failure ${calls}`); realOpen(); });
    // Frenchie's review of #153: this outcome is its own message. It must not claim which data is live; it asks the user to check and names the safety copy.
    await expect(service.restoreBackup(backup)).rejects.toThrow(/could not be restored properly.*please check it.*before-restore\.bak/i);
    expect(calls).toBe(3);                                              // restored file, put-back copy, final retry
    expect(names(db)).toEqual(['A', 'B']);
    db.close();
  });
  it('C3 if nothing can be reopened, the error says where the safety copy is', async () => {
    const { dir, db, add, service } = setup(['A']);
    const backup = join(tempDir(), 'good.sqlite'); await service.createBackup(backup);
    add('B');
    vi.spyOn(db, 'open').mockImplementation(() => { throw new Error('simulated: cannot open'); });
    await expect(service.restoreBackup(backup)).rejects.toThrow(new RegExp(`safety copy.*${SAFETY.replace(/\./g, '\\.')}`, 'i'));
    expect(existsSync(join(dir, `live.sqlite${SAFETY}`))).toBe(true);   // the safety copy is still there to be used by hand
  });
});

describe('C4 no helper files left behind', () => {
  it('after a put-back there is no .putback or .restoring file', async () => {
    const { dir, db, add, service } = setup(['A']);
    const backup = join(tempDir(), 'good.sqlite'); await service.createBackup(backup);
    add('B');
    const realOpen = db.open.bind(db); let calls = 0;
    vi.spyOn(db, 'open').mockImplementation(() => { if (++calls === 1) throw new Error('simulated'); realOpen(); });
    await expect(service.restoreBackup(backup)).rejects.toThrow(/previous data was put back/i);
    expect(readdirSync(dir).filter(f => /\.(putback|restoring)$/.test(f))).toEqual([]);
    expect(names(db)).toEqual(['A', 'B']);
    db.close();
  });
});
