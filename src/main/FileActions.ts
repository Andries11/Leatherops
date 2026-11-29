import { BrowserWindow, dialog, shell } from 'electron';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { PdfResult } from '../services/PdfService';
import type { SettingsService } from '../services/SettingsService';
import type { BackupService } from '../infra/BackupService';
import type { IpcResult } from '../shared/ipc';
import type { DiagnosticsService } from '../infra/DiagnosticsService';
import { diagnosticsFileName } from '../infra/DiagnosticsService';
import { backupFileName } from './backupName';
import { PreviewFolder } from './PreviewFolder';

export interface AppDirs { data: string; logos: string; exports: string; backups: string }

/** Everything that needs a native dialog or the file system lives here, away from the business services. */
export class FileActions {
  constructor(private readonly dirs: AppDirs, private readonly settings: SettingsService, private readonly backup: BackupService, private readonly diagnostics: DiagnosticsService, private readonly previews: PreviewFolder = new PreviewFolder()) {}

  async pickLogo(win: BrowserWindow): Promise<IpcResult<string | null>> {
    const r = await dialog.showOpenDialog(win, { title: 'Choose your logo', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: true, value: null };
    const error = this.settings.validateLogoPath(r.filePaths[0]);
    if (error) return { ok: false, message: error };
    mkdirSync(this.dirs.logos, { recursive: true });
    const stored = join(this.dirs.logos, `logo${extname(r.filePaths[0]).toLowerCase()}`);
    copyFileSync(r.filePaths[0], stored); // keep our own copy so the logo survives the original being moved
    return { ok: true, value: stored };
  }

  async previewPdf(pdf: PdfResult): Promise<IpcResult> {
    const file = join(this.previews.path, pdf.fileName);   // cleared at start and quit (#149)
    writeFileSync(file, pdf.data);
    const err = await shell.openPath(file);
    return err ? { ok: false, message: 'The PDF was created but no PDF viewer could open it.' } : { ok: true, value: file };
  }

  async savePdf(win: BrowserWindow, pdf: PdfResult): Promise<IpcResult<string | null>> {
    mkdirSync(this.dirs.exports, { recursive: true });
    const r = await dialog.showSaveDialog(win, { title: 'Save PDF', defaultPath: join(this.dirs.exports, pdf.fileName), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return { ok: true, value: null };
    writeFileSync(r.filePath, pdf.data);
    return { ok: true, value: r.filePath };
  }

  async createBackup(win: BrowserWindow): Promise<IpcResult<string | null>> {
    mkdirSync(this.dirs.backups, { recursive: true });
    const r = await dialog.showSaveDialog(win, { title: 'Save backup', defaultPath: join(this.dirs.backups, backupFileName(new Date())), filters: [{ name: 'Backup', extensions: ['sqlite'] }] });
    if (r.canceled || !r.filePath) return { ok: true, value: null };
    await this.backup.createBackup(r.filePath);
    return { ok: true, value: r.filePath };
  }

  async restoreBackup(win: BrowserWindow): Promise<IpcResult<boolean>> {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a backup to restore', properties: ['openFile'], defaultPath: this.dirs.backups, filters: [{ name: 'Backup', extensions: ['sqlite'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: true, value: false };
    this.backup.validateBackup(r.filePaths[0]); // throws ValidationError before anything is touched
    const confirm = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Restore', 'Cancel'], defaultId: 1, cancelId: 1, title: 'Restore backup',
      message: 'Replace all current data with this backup?', detail: 'A safety copy of your current data is kept next to the database file.',
    });
    if (confirm.response !== 0) return { ok: true, value: false };
    await this.backup.restoreBackup(r.filePaths[0]);
    return { ok: true, value: true };
  }

  async openDataFolder(): Promise<IpcResult> {
    await shell.openPath(this.dirs.data);
    return { ok: true, value: this.dirs.data };
  }

  /**
   * Saves the diagnostics bundle (logs and system facts, no customer data, no database) where the user chooses.
   * @param win the window the save dialog belongs to
   * @returns the saved file's path, or null if the user cancelled
   */
  async exportDiagnostics(win: BrowserWindow): Promise<IpcResult<string | null>> {
    mkdirSync(this.dirs.exports, { recursive: true });
    const r = await dialog.showSaveDialog(win, { title: 'Save diagnostics file', defaultPath: join(this.dirs.exports, diagnosticsFileName(new Date())), filters: [{ name: 'Text', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return { ok: true, value: null };
    writeFileSync(r.filePath, this.diagnostics.buildBundle(), 'utf8');
    return { ok: true, value: r.filePath };
  }

  /** @returns the log folder's path after opening it in the file explorer */
  async openLogFolder(): Promise<IpcResult> {
    const dir = join(this.dirs.data, 'logs');
    await shell.openPath(dir);
    return { ok: true, value: dir };
  }
}
