import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Preferences { autoUpdate: boolean; lastSeenVersion: string | null }

const DEFAULTS: Preferences = { autoUpdate: true, lastSeenVersion: null };

/**
 * Small per-machine settings in a JSON file next to the database (NOT in the database, so storing them never needs a schema change).
 * Reading is forgiving: a missing, damaged or wrongly-typed file falls back to the defaults. Writing is atomic (temp file then rename).
 */
export class AppPreferences {
  constructor(private readonly filePath: string) {}

  get(): Preferences {
    try {
      const raw: unknown = JSON.parse(readFileSync(this.filePath, 'utf8'));
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...DEFAULTS };
      const r = raw as Record<string, unknown>;
      return {
        autoUpdate: typeof r.autoUpdate === 'boolean' ? r.autoUpdate : DEFAULTS.autoUpdate,
        lastSeenVersion: typeof r.lastSeenVersion === 'string' && /^\d+\.\d+\.\d+$/.test(r.lastSeenVersion) ? r.lastSeenVersion : null,
      };
    } catch { return { ...DEFAULTS }; }
  }

  update(patch: Partial<Preferences>): Preferences {
    const next: Preferences = { ...this.get(), ...patch };
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify(next, null, 2));
    renameSync(tmp, this.filePath);
    return next;
  }
}
