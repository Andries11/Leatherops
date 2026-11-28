import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from '../src/infra/Database';
import { MIGRATIONS } from '../src/infra/migrations';
import { NewerDatabaseError } from '../src/domain/errors';
import { startupFailureMessage } from '../src/main/startupMessage';
import { tempDir } from './helpers';

// Ticket #29: an OLDER app must refuse a database that a NEWER app already upgraded, and must leave that file untouched.
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const OLDER_APP = MIGRATIONS.slice(0, -1); // an app that only knows the migrations before the latest one

describe('refusing a newer database (#29)', () => {
  it('an older app refuses a file with a higher schema version, with a clear message', () => {
    const file = join(tempDir(), 'data.sqlite');
    const newer = new Database(file); newer.open(); newer.close();
    const older = new Database(file, undefined, OLDER_APP);
    expect(() => older.open()).toThrow(NewerDatabaseError);
    expect(() => new Database(file, undefined, OLDER_APP).open()).toThrow(/newer version/i);
  });

  it('the refused file is byte-for-byte unchanged and no backup or extra file is created', () => {
    const dir = tempDir();
    const file = join(dir, 'data.sqlite');
    const newer = new Database(file); newer.open(); newer.close();
    const before = sha(file); const filesBefore = readdirSync(dir).sort();
    try { new Database(file, undefined, OLDER_APP).open(); } catch { /* expected */ }
    expect(sha(file)).toBe(before);
    expect(readdirSync(dir).filter(f => !f.endsWith('-wal') && !f.endsWith('-shm')).sort()).toEqual(filesBefore.filter(f => !f.endsWith('-wal') && !f.endsWith('-shm')));
  });

  it('a normal file of the same version still opens', () => {
    const file = join(tempDir(), 'data.sqlite');
    const first = new Database(file); first.open(); first.close();
    const again = new Database(file); expect(() => again.open()).not.toThrow(); again.close();
  });

  it('the start-up error dialog shows the clear message for a newer database, and a generic one otherwise', () => {
    expect(startupFailureMessage(new NewerDatabaseError(7, 6))).toMatch(/newer version of the app/i);
    expect(startupFailureMessage(new Error('disk exploded'))).toMatch(/could not be opened/i);
    expect(startupFailureMessage(new Error('disk exploded'))).not.toContain('disk exploded'); // internals stay in the log
  });
});
