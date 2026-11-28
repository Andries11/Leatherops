import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { Database } from '../infra/Database';
import { Logger } from '../infra/Logger';
import { AppContainer } from './AppContainer';
import { IpcRouter } from './IpcRouter';
import { IPC_ALLOWLIST } from './ipcAllowlist';
import { IpcRegistrar } from './IpcRegistrar';
import { SenderGuard } from './SenderGuard';
import { AppDirs, FileActions } from './FileActions';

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
    this.router = new IpcRouter(this.container.ipcServices, IPC_ALLOWLIST, this.logger);
    this.files = new FileActions(dirs, this.container.settingsService, this.container.backupService);
    this.registerIpc();
    Menu.setApplicationMenu(null);
    this.createWindow();
  }

  private registerIpc(): void {
    const win = () => this.win!;
    const guard = new SenderGuard(() => (this.win && !this.win.isDestroyed() ? this.win.webContents.id : null), join(__dirname, '..', 'ui', 'index.html'));
    new IpcRegistrar({
      guard, router: this.router, logger: this.logger, pdf: this.container.pdfService,
      files: {
        pickLogo: () => this.files.pickLogo(win()), previewPdf: pdf => this.files.previewPdf(pdf), savePdf: pdf => this.files.savePdf(win(), pdf),
        createBackup: () => this.files.createBackup(win()), restoreBackup: () => this.files.restoreBackup(win()), openDataFolder: () => this.files.openDataFolder(),
      },
    }).register(ipcMain);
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
