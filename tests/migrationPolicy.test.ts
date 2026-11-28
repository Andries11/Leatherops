import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Database } from '../src/infra/Database';
import { MIGRATIONS, type Migration } from '../src/infra/migrations';
import { findDestructiveStatements, migrationChecksum } from '../src/infra/migrationPolicy';
import { databaseAtVersion, dumpAll, lostData } from './migrationHarness';
import { customerInput } from './helpers';

// Ticket #30, the owner's database-change policy (docs/DATABASE-CHANGES.md): additive first, never edit a released migration,
// every migration is tested against the PREVIOUS layout with real rows, and the pre-migration safety backup is kept.
// A destructive migration (drop/rename) may only be added by listing its version HERE, with the owner's written approval in the PR, and only after the column/table has been unused for a full release (two-step removal).
const OWNER_APPROVED_DESTRUCTIVE: number[] = [];
const released: Record<string, string> = JSON.parse(readFileSync('tests/fixtures/released-migrations.json', 'utf8'));

// A made-up next migration used only to prove the checks work (additive, so it is allowed).
const additive: Migration = { version: 99, name: 'add nickname (test only)', sql: 'ALTER TABLE customer ADD COLUMN nickname TEXT NOT NULL DEFAULT \'\';' };
const destructive: Migration = { version: 99, name: 'drop phone (test only)', sql: 'ALTER TABLE customer DROP COLUMN phone;' };

describe('policy 4: a released migration is never edited or removed', () => {
  it('every released migration still has exactly its released checksum', () => {
    for (const [version, sum] of Object.entries(released).filter(([k]) => k !== '_note')) {
      const m = MIGRATIONS.find(x => x.version === Number(version));
      expect(m, `released migration ${version} is missing`).toBeDefined();
      expect(migrationChecksum(m!), `released migration ${version} was edited`).toBe(sum);
    }
  });
  it('every migration in the code is recorded in the released list (add its checksum in the same PR)', () => {
    for (const m of MIGRATIONS) expect(released[String(m.version)], `migration ${m.version} has no checksum in tests/fixtures/released-migrations.json`).toBeDefined();
  });
});

describe('policy 1 and 2: additive first, no silent drops or renames', () => {
  it('the detector flags DROP TABLE / DROP COLUMN / RENAME and ignores additions', () => {
    expect(findDestructiveStatements('ALTER TABLE a DROP COLUMN b;')).toEqual(['DROP COLUMN']);
    expect(findDestructiveStatements('drop  table x; ALTER TABLE a RENAME TO b; ALTER TABLE a RENAME COLUMN c TO d;')).toEqual(['DROP TABLE', 'RENAME TO', 'RENAME COLUMN']);
    expect(findDestructiveStatements('ALTER TABLE a ADD COLUMN b TEXT; CREATE TABLE c (id INTEGER);')).toEqual([]);
  });
  it('no migration after the first removes or renames anything (unless its version is in OWNER_APPROVED_DESTRUCTIVE)', () => {
    for (const m of MIGRATIONS.filter(x => x.version > 1 && !OWNER_APPROVED_DESTRUCTIVE.includes(x.version))) expect(findDestructiveStatements(m.sql), `migration ${m.version} (${m.name}) is destructive: needs owner approval and two-step removal`).toEqual([]);
  });
});

describe('policy 3 and 6: a migration keeps every row and leaves the safety backup (tested on the harness)', () => {
  function migrateWith(next: Migration) {
    const { file, dir } = databaseAtVersion(1);
    const before = new Database(file, undefined, [MIGRATIONS[0]]); before.open();
    before.raw.prepare("INSERT INTO customer (name, phone, createdDate, updatedDate) VALUES (?, ?, 'd', 'd')").run(customerInput().name, '082 555 0100');
    const dumpBefore = dumpAll(before); before.close();
    const after = new Database(file, undefined, [MIGRATIONS[0], next]); after.open();
    const dumpAfter = dumpAll(after); after.close();
    return { dumpBefore, dumpAfter, dir, file };
  }
  it('an additive migration loses nothing and keeps the pre-migration backup', () => {
    const r = migrateWith(additive);
    expect(lostData(r.dumpBefore, r.dumpAfter)).toEqual([]);
    expect(existsSync(`${r.file}.pre-migration-v1.bak`)).toBe(true);
  });
  it('the harness DOES report lost data (so a destructive migration cannot pass unnoticed)', () => {
    const r = migrateWith(destructive);
    expect(lostData(r.dumpBefore, r.dumpAfter).join(' ')).toContain('customer row 1 column phone');
  });
});
