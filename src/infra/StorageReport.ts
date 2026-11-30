import { lstatSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** What the Diagnostics screen shows about disk use. Sizes and fixed words only, never anything personal. */
export interface StorageSummary {
  databaseBytes: number;
  logsBytes: number;
  /** null when no Backups folder is known */
  backupsBytes: number | null;
  /** Plain-language warnings, empty when everything is within the limits. */
  warnings: string[];
}

/** The warning limits, in megabytes (docs/bloat-budgets.json, "runtime"). */
export interface StorageLimits { warnDatabaseMB: number; warnLogsMB: number; warnBackupsMB: number }

/** The app's own copy of the limits in docs/bloat-budgets.json (the docs folder is not shipped); tests/storageReport.test.ts keeps the two equal. */
export const DEFAULT_LIMITS: StorageLimits = { warnDatabaseMB: 500, warnLogsMB: 6, warnBackupsMB: 2048 };

const MAX_ENTRIES = 100_000;

/**
 * Measures the things that can grow on a user's PC and nobody hosts: the database file, the log folder and the Backups folder (ticket #165). Links are never
 * followed, a missing folder is 0 bytes, and only numbers and fixed words are returned.
 */
export class StorageReport {
  /**
   * @param where the database file, the log folder, and the Backups folder (null when not known)
   * @param limits the sizes above which a warning is shown
   */
  constructor(private readonly where: { databaseFile: string; logsDir: string; backupsDir: string | null }, private readonly limits: StorageLimits) {}

  /**
   * @returns the sizes and, when a limit is passed, a plain-language warning saying what is big and what the user can do
   */
  measure(): StorageSummary {
    const databaseBytes = StorageReport.fileBytes(this.where.databaseFile);
    const logsBytes = StorageReport.folderBytes(this.where.logsDir);
    const backupsBytes = this.where.backupsDir ? StorageReport.folderBytes(this.where.backupsDir) : null;
    const mb = (b: number) => (b / 1048576).toFixed(1);
    const warnings: string[] = [];
    if (databaseBytes > this.limits.warnDatabaseMB * 1048576) warnings.push(`The database is ${mb(databaseBytes)} MB, which is large. Ask your developer to check it.`);
    if (logsBytes > this.limits.warnLogsMB * 1048576) warnings.push(`The log files are ${mb(logsBytes)} MB, more than expected. Press Clear log, and tell your developer.`);
    if (backupsBytes !== null && backupsBytes > this.limits.warnBackupsMB * 1048576) warnings.push(`The Backups folder is ${mb(backupsBytes)} MB. You can delete old backups you no longer need, after keeping a copy somewhere safe.`);
    return { databaseBytes, logsBytes, backupsBytes, warnings };
  }

  /**
   * @param file a file path
   * @returns its size, or 0 when it does not exist
   */
  private static fileBytes(file: string): number { try { return statSync(file).size; } catch { return 0; } }

  /**
   * Adds up every file under a folder without following links, with a cap on how many entries are visited.
   * @param dir the folder
   * @returns bytes, or 0 when the folder does not exist
   */
  private static folderBytes(dir: string): number {
    let total = 0, seen = 0;
    const walk = (d: string): void => {
      let names: string[];
      try { names = readdirSync(d); } catch { return; }
      for (const name of names) {
        if (++seen > MAX_ENTRIES) return;
        const p = join(d, name);
        try {
          const st = lstatSync(p);
          if (st.isSymbolicLink()) continue;
          if (st.isDirectory()) walk(p); else if (st.isFile()) total += st.size;
        } catch { /* a file that vanished or is locked is skipped */ }
      }
    };
    walk(dir);
    return total;
  }
}
