import BetterSqlite3 from 'better-sqlite3';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from './Database';
import { LATEST_SCHEMA_VERSION } from './migrations';
import { Logger } from './Logger';
import { ValidationError } from '../domain/errors';

const REQUIRED_TABLES = ['seller_settings', 'customer', 'product', 'material', 'quote', 'quote_item', 'invoice', 'invoice_item', 'sequence'];

/** Manual backup/restore of the whole local database (spec §8). PDFs are not included. */
export class BackupService {
  constructor(private readonly db: Database, private readonly logger: Logger) {}

  async createBackup(destination: string): Promise<void> {
    if (existsSync(destination)) rmSync(destination);
    await this.db.raw.backup(destination);
    // The live database runs in WAL mode and the copy keeps that setting, which makes SQLite create -shm and -wal files beside it
    // whenever it is opened (#58). Switch the copy to a plain single-file journal so a backup is ONE self-contained file.
    const copy = new BetterSqlite3(destination);
    try { copy.pragma('journal_mode = DELETE'); } finally { copy.close(); }
    this.logger.info('backup created', { destination });
  }

  /** Throws ValidationError if the file is not a usable backup of this application. */
  validateBackup(file: string): void {
    if (!existsSync(file)) throw new ValidationError('Backup file was not found.');
    let probe: BetterSqlite3.Database | null = null;
    // Check a temporary copy, never the user's file: opening a WAL-mode backup (older versions wrote those) creates helper files beside it (#58).
    const scratch = mkdtempSync(join(tmpdir(), 'lq-check-'));
    try {
      const checked = join(scratch, 'check.sqlite');
      copyFileSync(file, checked);
      probe = new BetterSqlite3(checked, { readonly: true, fileMustExist: true });
      const integrity = probe.pragma('integrity_check', { simple: true });
      if (integrity !== 'ok') throw new ValidationError('The backup file is damaged.');
      const tables = new Set((probe.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map(t => t.name));
      const missing = REQUIRED_TABLES.filter(t => !tables.has(t));
      if (missing.length) throw new ValidationError('This file is not a Leather Quoting backup.');
      const version = probe.pragma('user_version', { simple: true }) as number;
      if (version > LATEST_SCHEMA_VERSION) throw new ValidationError('This backup was made by a newer version of the application.');
    } catch (e) {
      if (e instanceof ValidationError) throw e;
      throw new ValidationError('This file is not a valid backup.');
    } finally {
      probe?.close();
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  /** Validates first; the active data is only replaced once the backup passes. Keeps a safety copy. */
  async restoreBackup(file: string): Promise<void> {
    this.validateBackup(file);
    const livePath = this.db.path;
    await this.createBackup(`${livePath}.before-restore.bak`);
    this.db.close();
    try {
      for (const ext of ['-wal', '-shm']) rmSync(livePath + ext, { force: true });
      copyFileSync(file, livePath);
    } finally {
      this.db.open(); // reopens and migrates older backups forward
    }
    this.logger.info('backup restored', { file });
  }
}
