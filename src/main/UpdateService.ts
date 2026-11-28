import { ValidationError } from '../domain/errors';
import type { Logger } from '../infra/Logger';
import type { AppPreferences } from './AppPreferences';

/** The few things we use from electron-updater's autoUpdater. A small interface so the logic is testable without the network. */
export interface UpdaterPort {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowPrerelease: boolean;
  allowDowngrade: boolean;
  checkForUpdates(): Promise<unknown>;
  on(event: string, listener: (...args: any[]) => void): unknown;
}

export type UpdateState = 'unavailable' | 'disabled' | 'idle' | 'checking' | 'downloading' | 'ready' | 'up-to-date' | 'offline';

export interface UpdateStatus {
  state: UpdateState;
  enabled: boolean;
  currentVersion: string;
  availableVersion: string | null;
  progressPercent: number | null;
  /** Friendly text for the Settings screen. Never contains technical error details. */
  message: string;
}

/**
 * Optional auto-update from this project's public GitHub Releases (issue #31). The ONLY network call the app makes.
 * - On by default, checked once at start, with a switch to turn it off; "Check now" is an explicit user action.
 * - Offline or any failure is silent: logged, shown as a friendly status, never thrown.
 * - New versions download in the background and install when the app is next closed. This class never restarts the app.
 * - Only the installed app updates; a development run never touches the updater.
 */
export class UpdateService {
  private state: UpdateState;
  private available: string | null = null;
  private progress: number | null = null;
  private inFlight: Promise<void> | null = null;
  private started = false;

  constructor(
    private readonly updater: UpdaterPort,
    private readonly prefs: AppPreferences,
    private readonly logger: Logger,
    private readonly opts: { currentVersion: string; isPackaged: boolean },
  ) {
    this.state = this.initialState();
  }

  /** Configures the updater, listens to its events, and (if enabled) checks once. Safe to call more than once. */
  start(): void {
    this.attach();
    if (this.opts.isPackaged && this.enabled()) void this.check();
  }

  status(): UpdateStatus {
    return { state: this.state, enabled: this.enabled(), currentVersion: this.opts.currentVersion, availableVersion: this.available, progressPercent: this.progress, message: this.message() };
  }

  /** The user pressed "Check now": works even when automatic checking is off. */
  async checkNow(): Promise<UpdateStatus> {
    this.attach();
    if (this.opts.isPackaged) await this.check();
    return this.status();
  }

  /** Called from the renderer, so the value is untrusted. */
  setEnabled(enabled: unknown): UpdateStatus {
    if (typeof enabled !== 'boolean') throw new ValidationError('Invalid setting.');
    this.attach();
    this.prefs.update({ autoUpdate: enabled });
    if (this.opts.isPackaged) {
      if (!enabled) { if (this.state !== 'ready') this.state = 'disabled'; }
      else { if (this.state === 'disabled') this.state = 'idle'; void this.check(); }
    }
    return this.status();
  }

  // ---- internals ----

  private enabled(): boolean { return this.prefs.get().autoUpdate; }

  private initialState(): UpdateState {
    if (!this.opts.isPackaged) return 'unavailable';
    return this.enabled() ? 'idle' : 'disabled';
  }

  private attach(): void {
    if (this.started) return;
    this.started = true;
    this.updater.autoDownload = true;           // download in the background
    this.updater.autoInstallOnAppQuit = true;   // install when the app is next closed: no prompt, no forced restart
    this.updater.allowPrerelease = false;       // stable releases only
    this.updater.allowDowngrade = false;        // never go backwards
    this.updater.on('checking-for-update', () => { this.state = 'checking'; });
    this.updater.on('update-available', (info: { version?: string }) => { this.state = 'downloading'; this.available = info?.version ?? null; this.progress = 0; });
    this.updater.on('update-not-available', () => { this.state = 'up-to-date'; this.available = null; this.progress = null; });
    this.updater.on('download-progress', (p: { percent?: number }) => { this.state = 'downloading'; this.progress = Math.max(0, Math.min(100, Math.round(Number(p?.percent) || 0))); });
    this.updater.on('update-downloaded', (info: { version?: string }) => { this.state = 'ready'; this.available = info?.version ?? this.available; this.progress = 100; });
    this.updater.on('error', (e: unknown) => this.fail(e));
  }

  /** One check at a time; failures never escape. */
  private check(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    this.state = this.state === 'ready' ? 'ready' : 'checking';
    this.inFlight = (async () => {
      try {
        await this.updater.checkForUpdates();
        if (this.state === 'checking') this.state = 'up-to-date';
      } catch (e) {
        this.fail(e);
      } finally {
        this.inFlight = null;
      }
    })();
    return this.inFlight;
  }

  private fail(e: unknown): void {
    this.logger.warn('update check failed', { error: e instanceof Error ? e.message : String(e) });
    if (this.state !== 'ready') this.state = 'offline';                 // a finished download stays "ready" even if a later check fails
  }

  private message(): string {
    const v = this.opts.currentVersion;
    switch (this.state) {
      case 'unavailable': return 'Updates only work in the installed app.';
      case 'disabled': return 'Automatic updates are switched off.';
      case 'idle': return 'Waiting to check for updates.';
      case 'checking': return 'Checking for updates…';
      case 'up-to-date': return `You have the latest version (v${v}).`;
      case 'downloading': return `Downloading version ${this.available ?? ''}${this.progress !== null ? ` (${this.progress}%)` : ''}…`.replace(/\s+…/, '…');
      case 'ready': return `Version ${this.available} is ready. It will be installed when you close the app.`;
      case 'offline': return 'Could not check for updates. This is normal when you are offline.';
    }
  }
}
