import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

/** The only folder name this class will ever clear: a wrong path can never wipe something else. */
export const PREVIEW_FOLDER_NAME = 'leather-quoting-preview';

/**
 * The temporary folder where "Preview PDF" writes quotes and invoices before the system PDF viewer opens them. These files name customers and show
 * addresses, so the folder is emptied when the app starts and when it quits (ticket #149).
 */
export class PreviewFolder {
  /**
   * @param dir the preview folder; its last part must be exactly "leather-quoting-preview"
   * @throws Error when the folder has any other name (nothing is touched)
   */
  constructor(private readonly dir: string = join(tmpdir(), PREVIEW_FOLDER_NAME)) {
    if (basename(dir) !== PREVIEW_FOLDER_NAME) throw new Error(`The preview folder must be named ${PREVIEW_FOLDER_NAME}.`);
  }

  /** @returns the folder's path, created if it does not exist yet */
  get path(): string { mkdirSync(this.dir, { recursive: true }); return this.dir; }

  /**
   * Deletes everything inside the folder (files and sub-folders), never the folder's parent or siblings. A missing folder is fine. A file that cannot be
   * deleted (a PDF viewer still has it open on Windows) is skipped silently; the next start tries again.
   */
  clear(): void {
    if (!existsSync(this.dir)) return;
    let names: string[] = [];
    try { names = readdirSync(this.dir); } catch { return; }
    for (const name of names) { try { rmSync(join(this.dir, name), { recursive: true, force: true }); } catch { /* still open: retried at the next start */ } }
  }
}
