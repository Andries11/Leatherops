import { join } from 'node:path';
import { Database } from '../src/infra/Database';
import { MIGRATIONS, type Migration } from '../src/infra/migrations';
import { tempDir } from './helpers';

export type Dump = Record<string, Record<string, unknown>[]>;

/** Creates a real database file laid out exactly as it was at `version` (only the first `version` migrations applied). */
export function databaseAtVersion(version: number, migrations: Migration[] = MIGRATIONS): { file: string; dir: string } {
  const dir = tempDir();
  const file = join(dir, 'data.sqlite');
  const db = new Database(file, undefined, migrations.filter(m => m.version <= version));
  db.open(); db.close();
  return { file, dir };
}

/** Every row of every user table, so a test can compare before and after a migration. */
export function dumpAll(db: Database): Dump {
  const tables = (db.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map(t => t.name);
  const out: Dump = {};
  for (const t of tables) out[t] = db.raw.prepare(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[];
  return out;
}

/** Returns what was lost: any row (or any old column value of a row) in `before` that is missing or different in `after`. New columns are ignored (additions are allowed). */
export function lostData(before: Dump, after: Dump): string[] {
  const lost: string[] = [];
  for (const [table, rows] of Object.entries(before)) {
    const now = after[table];
    if (!now) { lost.push(`table ${table} is gone`); continue; }
    rows.forEach((row, i) => {
      const match = now[i];
      if (!match) { lost.push(`${table} row ${i + 1} is gone`); return; }
      for (const [col, val] of Object.entries(row)) if (!(col in match) || match[col] !== val) lost.push(`${table} row ${i + 1} column ${col} changed or was removed`);
    });
  }
  return lost;
}
