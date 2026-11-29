import BetterSqlite3 from 'better-sqlite3';
import { copyFileSync, existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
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
    this.logger.info('backup created', { file: basename(destination) });   // base name only: the folder may carry a customer's name (#121)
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

  /**
   * Restores a backup without ever leaving the live database replaced by something the app cannot open (review of PR #61, #80):
   * 1. the backup is checked (validateBackup) and PROVEN to open with this app's migrations on a throwaway copy;
   * 2. a safety copy of the live data is taken;
   * 3. the backup is copied next to the live file and swapped in with one rename;
   * 4. if opening it still fails, the safety copy is put back and the error says so.
   */
  async restoreBackup(file: string): Promise<void> {
    this.validateBackup(file);
    this.proveItOpens(file);
    const livePath = this.db.path;
    const safety = `${livePath}.before-restore.bak`;
    const incoming = `${livePath}.restoring`;
    await this.createBackup(safety);
    this.checkSafetyCopy(safety);                         // BEFORE anything live is touched: the way back must itself be good (#116)
    this.db.close();
    try {
      copyFileSync(file, incoming);                       // same folder = same volume, so the rename below is a single step
      for (const ext of ['-wal', '-shm']) rmSync(livePath + ext, { force: true });
      renameSync(incoming, livePath);
      this.db.open();                                     // reopens and migrates older backups forward
    } catch (e) {
      this.logger.error('restore failed, putting the safety copy back', e);
      rmSync(incoming, { force: true });
      this.putBack(safety, livePath);
      throw new ValidationError('The backup could not be restored. Your previous data was put back.');
    }
    this.logger.info('backup restored', { file: basename(file) });
  }

  /** Opens a throwaway copy of the backup with the application's own migrations and reads every required table. Nothing live is touched. */
  private proveItOpens(file: string): void {
    const scratch = mkdtempSync(join(tmpdir(), 'lq-restore-'));
    try {
      const copy = join(scratch, 'check.sqlite');
      copyFileSync(file, copy);
      const probe = new Database(copy, this.logger);
      try {
        probe.open();
        for (const t of REQUIRED_TABLES) probe.raw.prepare(`SELECT count(*) FROM "${t}"`).get();
      } finally { probe.close(); }
    } catch (e) {
      this.logger.warn('backup refused: it cannot be opened by this version', { error: e instanceof Error ? e.message : String(e) });
      throw new ValidationError('This backup could not be opened by this version of the app, so nothing was changed.');
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  /**
   * Makes sure the safety copy taken before a restore is a good backup (intact, our tables, opens with our migrations) while the live database is still untouched.
   * @param safety path of the safety copy
   * @throws ValidationError "...nothing was changed" when it is not usable, so the restore stops before it starts
   */
  private checkSafetyCopy(safety: string): void {
    try { this.validateBackup(safety); this.proveItOpens(safety); }
    catch (e) {
      this.logger.error('restore stopped: the safety copy of the current data is not usable', e);
      throw new ValidationError('The app could not make a safe copy of your current data first, so nothing was changed.');
    }
  }

  /**
   * Puts the pre-restore safety copy back as the live database and reopens it. The copy is staged next to the live file and swapped in with one rename.
   * Whatever goes wrong, one last attempt is made to reopen the live database; if that fails too the error says where the safety copy is.
   * @param safety path of the safety copy
   * @param livePath path of the live database file
   * @throws ValidationError only when the live database cannot be reopened at all (the message names the safety copy)
   */
  private putBack(safety: string, livePath: string): void {
    const staged = `${livePath}.putback`;
    try {
      this.db.close();
      for (const ext of ['-wal', '-shm']) rmSync(livePath + ext, { force: true });
      copyFileSync(safety, staged);
      renameSync(staged, livePath);
      this.db.open();
    } catch (e) {
      this.logger.error('putting the safety copy back failed, trying once more to reopen', e);
      rmSync(staged, { force: true });
      try { this.db.close(); this.db.open(); }
      catch (again) {
        this.logger.error('the live database could not be reopened', again);
        throw new ValidationError(`The backup could not be restored and your data could not be reopened automatically. Your previous data is kept in the safety copy ${safety}. Please close the app and contact your developer.`);
      }
      throw new ValidationError('The backup could not be restored. Your previous data was reopened.');
    }
  }
}
