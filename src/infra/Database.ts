import BetterSqlite3 from 'better-sqlite3';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Logger } from './Logger';
import { ForeignDatabaseError, NewerDatabaseError } from '../domain/errors';
import { MIGRATIONS, Migration } from './migrations';

/** SQLite `application_id` that marks a file as ours ("LQDS"). Not a schema change: it lives in the file header (#81). */
export const APPLICATION_ID = 0x4C514453;

/**
 * Owns the single embedded SQLite connection. Repositories ask for `raw` on every call,
 * so the connection can be closed and reopened by restore without stale references.
 */
export class Database {
  private conn: BetterSqlite3.Database | null = null;

  constructor(
    private readonly filePath: string,
    private readonly logger: Logger = new Logger(null),
    private readonly migrations: Migration[] = MIGRATIONS,
  ) {}

  get path(): string { return this.filePath; }

  get raw(): BetterSqlite3.Database {
    if (!this.conn) throw new Error('Database is not open');
    return this.conn;
  }

  /** Opens the file, takes a pre-migration backup if the schema is out of date, then migrates. */
  open(): void {
    if (this.filePath !== ':memory:') mkdirSync(dirname(this.filePath), { recursive: true });
    this.conn = new BetterSqlite3(this.filePath);
    // Identity first (#81): another program's file, even one claiming a high version, is "not ours", not "newer".
    this.requireOurs();
    // Refuse a file saved by a NEWER app BEFORE any setting is changed or anything is migrated, so it stays untouched (#29).
    const found = this.conn.pragma('user_version', { simple: true }) as number;
    const supported = Math.max(0, ...this.migrations.map(m => m.version));
    if (found > supported) { this.conn.close(); this.conn = null; throw new NewerDatabaseError(found, supported); }
    this.conn.pragma('journal_mode = WAL');
    this.conn.pragma('foreign_keys = ON');
    this.migrate();
    this.conn.pragma(`application_id = ${APPLICATION_ID}`);        // stamp new and older files (id 0) so they are recognised from now on
  }

  /**
   * Refuses a file that is not ours BEFORE anything is changed (#81): a different application_id, or tables but no id and none of our core tables.
   * An empty file (no tables) is a new database. A file from before the identity mark (id 0) that has our core table is an older install and is accepted.
   * @throws ForeignDatabaseError when the file is another program's
   */
  private requireOurs(): void {
    const conn = this.conn!;
    const id = conn.pragma('application_id', { simple: true }) as number;
    const tables = (conn.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(t => t.name);
    const foreign = id !== 0 ? id !== APPLICATION_ID : tables.length > 0 && !tables.includes('seller_settings');
    if (foreign) { conn.close(); this.conn = null; throw new ForeignDatabaseError(); }
  }

  close(): void {
    this.conn?.close();
    this.conn = null;
  }

  get schemaVersion(): number { return this.raw.pragma('user_version', { simple: true }) as number; }

  /** Runs `fn` in a transaction; any throw rolls everything back (NFR-07). */
  transaction<T>(fn: () => T): T { return this.raw.transaction(fn)(); }

  private migrate(): void {
    const current = this.schemaVersion;
    const pending = this.migrations.filter(m => m.version > current);
    if (pending.length === 0) return;
    if (current > 0 && this.filePath !== ':memory:') this.backupBeforeMigration(current);
    for (const m of pending) {
      this.transaction(() => {
        this.raw.exec(m.sql);
        this.raw.pragma(`user_version = ${m.version}`);
      });
      this.logger.info('migration applied', { version: m.version, name: m.name });
    }
  }

  private backupBeforeMigration(fromVersion: number): void {
    this.raw.pragma('wal_checkpoint(TRUNCATE)');
    const target = `${this.filePath}.pre-migration-v${fromVersion}.bak`;
    if (!existsSync(target)) copyFileSync(this.filePath, target);
  }
}
