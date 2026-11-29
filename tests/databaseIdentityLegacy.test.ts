// Ticket #126 (PR #113 review): legacy database variants must keep opening. Requirements (rule recorded in docs/DATABASE-CHANGES.md):
//   L1 A database from before the identity mark (application_id 0, our layout, with data) opens, loses nothing and is stamped.
//   L2 A legacy backup (id 0) can be restored through the normal restore, and the live database ends up stamped.
//   L3 A file with OUR id but a NEWER schema is refused as "newer", not as "foreign" (identity first, then version).
//   L4 The marker is unconditional and documented: a non-zero id that is not ours is always refused.
import { describe, it, expect } from 'vitest';
import BetterSqlite3 from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPLICATION_ID, Database } from '../src/infra/Database';
import { BackupService } from '../src/infra/BackupService';
import { Logger } from '../src/infra/Logger';
import { ForeignDatabaseError, NewerDatabaseError } from '../src/domain/errors';
import { AppContainer } from '../src/main/AppContainer';
import { customerInput, tempDir } from './helpers';
import { databaseAtVersion, dumpAll, lostData } from './migrationHarness';

const unstamp = (file: string) => { const d = new BetterSqlite3(file); try { d.pragma('application_id = 0'); d.pragma('journal_mode = DELETE'); } finally { d.close(); } };

describe('legacy databases (#126)', () => {
  it('L1 an older database without an id opens, keeps every row, and is stamped', () => {
    const { file } = databaseAtVersion(1);
    const seed = new Database(file); seed.open();
    const app = new AppContainer(seed); app.customerService.create(customerInput({ name: 'Legacy Customer' }));
    const before = dumpAll(seed); seed.close(); unstamp(file);
    const db = new Database(file); db.open();
    expect(db.raw.pragma('application_id', { simple: true })).toBe(APPLICATION_ID);
    expect(lostData(before, dumpAll(db))).toEqual([]);
    db.close();
  });

  it('L2 a legacy backup restores, and the live database ends up stamped', async () => {
    const { file: legacy } = databaseAtVersion(1); unstamp(legacy);
    const live = new Database(join(tempDir(), 'live.sqlite')); live.open();
    await new BackupService(live, new Logger(null)).restoreBackup(legacy);
    expect(live.raw.pragma('application_id', { simple: true })).toBe(APPLICATION_ID);
    live.close();
  });

  it('L3 our id with a newer schema is "newer", not "foreign"', () => {
    const { file } = databaseAtVersion(1);
    const raw = new BetterSqlite3(file); raw.pragma('user_version = 99'); raw.pragma('journal_mode = DELETE'); raw.close();
    expect(() => new Database(file).open()).toThrow(NewerDatabaseError);
  });

  it('L4 a non-zero id that is not ours is always refused, and the rule is written down', () => {
    const { file } = databaseAtVersion(1);
    const raw = new BetterSqlite3(file); raw.pragma('application_id = 4242'); raw.pragma('journal_mode = DELETE'); raw.close();
    expect(() => new Database(file).open()).toThrow(ForeignDatabaseError);
    expect(readFileSync('docs/DATABASE-CHANGES.md', 'utf8')).toMatch(/application_id[\s\S]{0,300}unconditional/i);
  });
});
