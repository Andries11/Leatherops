import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { Database } from '../infra/Database';
import { Logger } from '../infra/Logger';
import { AppContainer } from './AppContainer';
import { IpcRouter } from './IpcRouter';
import { AppDirs, FileActions } from './FileActions';
import { CHANNELS, PdfAction, PdfKind } from '../shared/ipc';

/** Electron shell: window lifecycle + wiring. Business logic lives in services, never here. */
class Application {
  private win: BrowserWindow | null = null;
  private logger!: Logger;
  private container!: AppContainer;
  private router!: IpcRouter;
  private files!: FileActions;

  start(): void {
    if (!app.requestSingleInstanceLock()) { app.quit(); return; }
    app.on('second-instance', () => { if (this.win) { if (this.win.isMinimized()) this.win.restore(); this.win.focus(); } });
    app.whenReady().then(() => this.boot()).catch(e => this.fatal(e));
    app.on('window-all-closed', () => app.quit());
  }

  private boot(): void {
    const data = join(app.getPath('userData'), 'data');
    const dirs: AppDirs = { data, logos: join(data, 'logos'), exports: join(app.getPath('documents'), 'Leather Quoting', 'Exports'), backups: join(app.getPath('documents'), 'Leather Quoting', 'Backups') };
    mkdirSync(data, { recursive: true });
    this.logger = new Logger(join(data, 'logs', 'app.log'));
    process.on('uncaughtException', e => this.logger.error('uncaught exception', e));
    process.on('unhandledRejection', e => this.logger.error('unhandled rejection', e));

    const db = new Database(join(data, 'leather-quoting.sqlite'), this.logger);
    db.open();
    this.container = new AppContainer(db, this.logger);
    this.router = new IpcRouter(this.container.ipcServices, this.logger);
    this.files = new FileActions(dirs, this.container.settingsService, this.container.backupService);
    this.registerIpc();
    Menu.setApplicationMenu(null);
    this.createWindow();
  }

  private registerIpc(): void {
    const guard = async <T>(label: string, fn: () => Promise<T>) => {
      try { return await fn(); } catch (e) { return this.router.fail(e, label); }
    };
    const win = () => this.win!;
    ipcMain.handle(CHANNELS.call, (_e, service, method, args) => this.router.dispatch(service, method, args));
    ipcMain.handle(CHANNELS.pickLogo, () => guard('pickLogo', () => this.files.pickLogo(win())));
    ipcMain.handle(CHANNELS.pdf, (_e, kind: PdfKind, id: number, action: PdfAction) => guard(`pdf.${kind}`, async () => {
      if ((kind !== 'quote' && kind !== 'invoice') || !Number.isInteger(id)) throw new Error('bad pdf request');
      const pdf = kind === 'quote' ? await this.container.pdfService.renderQuote(id) : await this.container.pdfService.renderInvoice(id);
      return action === 'save' ? this.files.savePdf(win(), pdf) : this.files.previewPdf(pdf);
    }));
    ipcMain.handle(CHANNELS.createBackup, () => guard('backup', () => this.files.createBackup(win())));
    ipcMain.handle(CHANNELS.restoreBackup, () => guard('restore', () => this.files.restoreBackup(win())));
    ipcMain.handle(CHANNELS.openDataFolder, () => guard('openDataFolder', () => this.files.openDataFolder()));
  }

  private createWindow(): void {
    this.win = new BrowserWindow({
      width: 1200, height: 800, minWidth: 900, minHeight: 600, title: 'Leather Quoting System', show: false,
      webPreferences: { preload: join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    this.win.once('ready-to-show', () => this.win?.show());
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('will-navigate', e => e.preventDefault());
    void this.win.loadFile(join(__dirname, '..', 'ui', 'index.html')); // opens straight to the Dashboard: no login (spec §2.2)
  }

  private fatal(e: unknown): void {
    this.logger?.error('startup failed', e);
    dialog.showErrorBox('Leather Quoting System could not start', 'The local database could not be opened. Your data has not been changed. See the log file in the application data folder.');
    app.quit();
  }
}

new Application().start();
