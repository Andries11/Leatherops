import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * A tiny file that exists only while the app is running. If it is still there at the next start, the last run did not exit cleanly
 * (crash, power cut or forced close). Ticket #97.
 */
export class RunMarker {
  private readonly file: string;

  /** @param file where the marker file lives */
  constructor(file: string) { this.file = file; }   // plain field, so Node can run this file directly in the hard-kill test (#122)

  /**
   * Call once at start.
   * @returns true when the previous run did NOT exit cleanly
   */
  begin(): boolean {
    const crashed = existsSync(this.file);
    try { mkdirSync(dirname(this.file), { recursive: true }); writeFileSync(this.file, new Date().toISOString()); } catch { /* never crash */ }
    return crashed;
  }

  /** Call when the app quits normally. */
  end(): void { try { rmSync(this.file, { force: true }); } catch { /* never crash */ } }
}
