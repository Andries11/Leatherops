import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ElectronApplication, Page } from 'playwright-core';
import type { SmokeLog } from './Log.ts';
import type { FailureContext, SessionLike } from './types.ts';

type Playwright = typeof import('playwright-core');

/** Playwright is CommonJS; under ESM the named export can be missing, so fall back to the default export. */
async function loadElectron(): Promise<Playwright['_electron']> {
  const mod = (await import('playwright-core')) as unknown as Playwright & { default?: Playwright };
  return mod._electron ?? mod.default!._electron;
}

async function devElectronPath(): Promise<string> {
  const mod = (await import('electron')) as unknown as { default?: string } & string;
  return (mod.default ?? mod) as string;
}

export interface LaunchTarget { mode: 'dev' | 'installed'; exe: string | null }

export interface LaunchOptions extends LaunchTarget {
  /** The folder passed to Electron as --user-data-dir. The app keeps its database and logs under <dataDir>/data. */
  dataDir: string;
  outDir: string;
  scenarioId: string;
  log: SmokeLog;
}

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

/**
 * One running copy of the app, driven by Playwright. Collects console errors, takes screenshots, can restart (same data folder), and
 * gathers the evidence needed to understand a failure.
 */
export class AppSession implements SessionLike {
  app!: ElectronApplication;
  win!: Page;
  readonly consoleErrors: string[] = [];
  private shots = 0;
  private target: LaunchTarget;
  private readonly o: LaunchOptions;

  private constructor(o: LaunchOptions) { this.o = o; this.target = { mode: o.mode, exe: o.exe }; }

  static async launch(o: LaunchOptions): Promise<AppSession> {
    const s = new AppSession(o);
    await s.start();
    return s;
  }

  get userData(): string { return this.o.dataDir; }
  /** Files the app keeps (database, logs, logo, preferences). */
  dataFile(...parts: string[]): string { return join(this.o.dataDir, 'data', ...parts); }

  private async start(): Promise<void> {
    const electron = await loadElectron();
    const dev = this.target.mode === 'dev';
    if (!dev && !this.target.exe) throw new Error('installed mode needs an exe path');
    if (!dev && !existsSync(this.target.exe!)) throw new Error(`exe not found: ${this.target.exe}`);
    const sandbox = process.platform === 'linux' ? ['--no-sandbox'] : [];
    const args = dev ? [resolve('.'), `--user-data-dir=${this.o.dataDir}`, ...sandbox] : [`--user-data-dir=${this.o.dataDir}`, ...sandbox];
    this.o.log.event('info', this.o.scenarioId, null, `launching ${dev ? 'dev build' : this.target.exe}`, { dataDir: this.o.dataDir });
    this.app = await electron.launch({ executablePath: dev ? await devElectronPath() : this.target.exe!, args, timeout: 60_000 });
    this.win = await this.app.firstWindow();
    this.win.on('pageerror', e => this.consoleErrors.push(`pageerror: ${e.message}`));
    this.win.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') this.consoleErrors.push(`console.${m.type()}: ${m.text()}`); });
    await this.win.waitForSelector('h1', { timeout: 30_000 });
  }

  /** Closes the app and starts it again on the same data folder, optionally as a different build (used by the upgrade scenario). */
  async restart(target?: LaunchTarget): Promise<void> {
    await this.stop();
    if (target) this.target = target;
    await this.start();
  }

  async appVersion(): Promise<string> { return this.app.evaluate(({ app }) => app.getVersion()); }

  async shot(name: string): Promise<string> {
    const dir = join(this.o.outDir, 'screenshots');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${this.o.scenarioId}-${String(++this.shots).padStart(2, '0')}-${slug(name)}.png`);
    await this.win.screenshot({ path: file });
    return file;
  }

  /** What a person would be looking at: the main screen's text, plus any open dialog. */
  async domText(): Promise<string> {
    const main = await this.win.locator('main').innerText({ timeout: 3000 }).catch(() => '(no main screen)');
    const modal = await this.win.locator('.modal').first().innerText({ timeout: 1000 }).catch(() => '');
    const toasts = await this.win.locator('#toasts').innerText({ timeout: 1000 }).catch(() => '');
    return [main, modal && `--- open dialog ---\n${modal}`, toasts && `--- messages ---\n${toasts}`].filter(Boolean).join('\n').slice(0, 4000);
  }

  appLogTail(lines = 40): string[] {
    const file = this.dataFile('logs', 'app.log');
    if (!existsSync(file)) return ['(no app.log yet)'];
    return readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines);
  }

  async failureContext(): Promise<FailureContext> {
    let screenshot: string | null = null;
    try { screenshot = await this.shot('failure'); } catch { /* the window may be gone */ }
    return { screenshot, dom: await this.domText().catch(e => `(screen text unavailable: ${(e as Error).message})`), consoleErrors: [...this.consoleErrors], appLogTail: this.appLogTail() };
  }

  // --- stand-ins for native dialogs (they cannot be clicked by Playwright) ---
  async stubSave(path: string): Promise<void> {
    await this.app.evaluate(({ dialog }, p) => { (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p }); }, path);
  }
  async stubOpen(paths: string[]): Promise<void> {
    await this.app.evaluate(({ dialog }, ps) => { (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: ps }); }, paths);
  }
  async stubConfirm(response: number): Promise<void> {
    await this.app.evaluate(({ dialog }, r) => { (dialog as unknown as Record<string, unknown>).showMessageBox = async () => ({ response: r }); }, response);
  }

  private async stop(): Promise<void> {
    try {
      const log = this.dataFile('logs', 'app.log');
      if (existsSync(log)) { const dir = join(this.o.outDir, 'app-logs'); mkdirSync(dir, { recursive: true }); copyFileSync(log, join(dir, `${this.o.scenarioId}.log`)); }
    } catch { /* best effort */ }
    await this.app.close().catch(() => undefined);
  }

  async close(): Promise<void> { await this.stop(); }
}
