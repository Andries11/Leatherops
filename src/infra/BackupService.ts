import BetterSqlite3 from 'better-sqlite3';
import { copyFileSync, existsSync, rmSync } from 'node:fs';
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
    this.logger.info('backup created', { destination });
  }

  /** Throws ValidationError if the file is not a usable backup of this application. */
  validateBackup(file: string): void {
    if (!existsSync(file)) throw new ValidationError('Backup file was not found.');
    let probe: BetterSqlite3.Database | null = null;
    try {
      probe = new BetterSqlite3(file, { readonly: true, fileMustExist: true });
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
