import { BaseRepository } from './BaseRepository';

/** Read-only facts about the database for the diagnostics bundle. Never returns row contents. */
export class DiagnosticsRepository extends BaseRepository {
  /**
   * @returns how many rows each table holds (table name to count); no customer data is read
   */
  tableCounts(): Record<string, number> {
    const names = this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[];
    const out: Record<string, number> = {};
    for (const { name } of names) out[name] = (this.db.prepare(`SELECT COUNT(*) AS n FROM "${name.replace(/"/g, '""')}"`).get() as { n: number }).n;
    return out;
  }
}
