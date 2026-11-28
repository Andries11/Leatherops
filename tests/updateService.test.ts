// Requirements under test: GitHub issue #31 and the owner's decisions:
//   A1  Automatic updates are ON by default and checked when the app starts, with a Settings switch.
//   A2  Switched off = NO network call at all at start. "Check now" is an explicit user action and still works.
//   A3  Offline or any failure is silent: no throw, no popup, a friendly status, logged. Core use never depends on it.
//   A4  New versions download in the background and install when the app is next closed: no prompt, never an immediate restart.
//   A5  Only the installed app updates (a development run never touches the network). Stable releases only; never a downgrade.
//   A6  The status the Settings screen shows follows the updater's events.
import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/infra/Logger';
import { ValidationError } from '../src/domain/errors';
import { AppPreferences } from '../src/main/AppPreferences';
import { UpdateService, UpdaterPort } from '../src/main/UpdateService';

class FakeUpdater extends EventEmitter implements UpdaterPort {
  autoDownload = false; autoInstallOnAppQuit = false; allowPrerelease = true; allowDowngrade = true;
  checks = 0; quitAndInstallCalls = 0;
  failWith: Error | null = null;
  gate: Promise<void> | null = null;       // lets a test keep a check "in flight"
  async checkForUpdates() { this.checks++; if (this.gate) await this.gate; if (this.failWith) throw this.failWith; return null; }
  quitAndInstall() { this.quitAndInstallCalls++; }
}

function make(over: { packaged?: boolean; autoUpdate?: boolean; current?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lq-upd-'));
  const prefs = new AppPreferences(join(dir, 'preferences.json'));
  if (over.autoUpdate === false) prefs.update({ autoUpdate: false });
  const updater = new FakeUpdater();
  const logger = new Logger(null);
  const warn = vi.spyOn(logger, 'warn');
  const service = new UpdateService(updater, prefs, logger, { currentVersion: over.current ?? '0.2.0', isPackaged: over.packaged ?? true });
  return { dir, prefs, updater, logger, warn, service };
}
const settle = () => new Promise(r => setTimeout(r, 0));

describe('A1 on by default, checked at start', () => {
  it('with no saved preference, start() checks for updates exactly once', async () => {
    const { service, updater } = make();
    service.start(); await settle();
    expect(updater.checks).toBe(1);
    expect(service.status().enabled).toBe(true);
  });
  it('start() configures the updater: download automatically, install on quit, stable releases only, never downgrade', () => {
    const { service, updater } = make(); service.start();
    expect(updater).toMatchObject({ autoDownload: true, autoInstallOnAppQuit: true, allowPrerelease: false, allowDowngrade: false });
  });
});

describe('A2 switched off means no network call; Check now is still a deliberate action', () => {
  it('auto-update off: start() makes no check and the status says so', async () => {
    const { service, updater } = make({ autoUpdate: false });
    service.start(); await settle();
    expect(updater.checks).toBe(0);
    expect(service.status()).toMatchObject({ state: 'disabled', enabled: false });
  });
  it('auto-update off: Check now still checks once, because the user asked', async () => {
    const { service, updater } = make({ autoUpdate: false });
    service.start(); await service.checkNow();
    expect(updater.checks).toBe(1);
  });
  it('setEnabled(false) is saved across restarts and makes no network call; setEnabled(true) saves and checks now', async () => {
    const { service, updater, dir } = make();
    expect(service.setEnabled(false)).toMatchObject({ enabled: false, state: 'disabled' });
    expect(updater.checks).toBe(0);
    expect(new AppPreferences(join(dir, 'preferences.json')).get().autoUpdate).toBe(false);
    service.setEnabled(true); await settle();
    expect(updater.checks).toBe(1);
    expect(new AppPreferences(join(dir, 'preferences.json')).get().autoUpdate).toBe(true);
  });
  it.each([['a string', 'yes'], ['a number', 1], ['null', null], ['an object', {}]])('setEnabled rejects %s from the renderer (untrusted input)', (_n, value) => {
    const { service } = make();
    expect(() => service.setEnabled(value as unknown as boolean)).toThrow(ValidationError);
  });
});

describe('A3 failures are silent', () => {
  it('a failed check at start does not throw, sets a friendly "offline" status, and is logged', async () => {
    const { service, updater, warn } = make();
    updater.failWith = new Error('getaddrinfo ENOTFOUND github.com');
    expect(() => service.start()).not.toThrow(); await settle();
    const s = service.status();
    expect(s.state).toBe('offline');
    expect(s.message).toMatch(/offline/i);
    expect(s.message).not.toMatch(/ENOTFOUND|getaddrinfo|Error/);   // no technical text for the user
    expect(warn).toHaveBeenCalled();
  });
  it('an error event from the updater is handled the same way', async () => {
    const { service, updater, warn } = make(); service.start(); await settle();
    updater.emit('error', new Error('boom'));
    expect(service.status().state).toBe('offline'); expect(warn).toHaveBeenCalled();
  });
  it('Check now when offline resolves with the offline status instead of throwing', async () => {
    const { service, updater } = make(); updater.failWith = new Error('offline');
    await expect(service.checkNow()).resolves.toMatchObject({ state: 'offline' });
  });
});

describe('A4 download in the background, install on quit, never a prompt or immediate restart', () => {
  it('follows a full update: available -> progress -> downloaded, and NEVER calls quitAndInstall', async () => {
    const { service, updater } = make({ current: '0.2.0' }); service.start(); await settle();
    updater.emit('checking-for-update'); expect(service.status().state).toBe('checking');
    updater.emit('update-available', { version: '0.3.0' });
    expect(service.status()).toMatchObject({ state: 'downloading', availableVersion: '0.3.0' });
    updater.emit('download-progress', { percent: 42.7 });
    expect(service.status().progressPercent).toBe(43);
    updater.emit('update-downloaded', { version: '0.3.0' });
    const s = service.status();
    expect(s).toMatchObject({ state: 'ready', availableVersion: '0.3.0' });
    expect(s.message).toMatch(/0\.3\.0/); expect(s.message).toMatch(/close/i);   // tells the user it installs when they close the app
    expect(updater.quitAndInstallCalls).toBe(0);
  });
  it('"no update" reports the current version', async () => {
    const { service, updater } = make({ current: '0.2.0' }); service.start(); await settle();
    updater.emit('update-not-available', { version: '0.2.0' });
    expect(service.status()).toMatchObject({ state: 'up-to-date' });
    expect(service.status().message).toContain('0.2.0');
  });
  it('progress is clamped to 0..100', async () => {
    const { service, updater } = make(); service.start(); await settle();
    updater.emit('download-progress', { percent: 250 }); expect(service.status().progressPercent).toBe(100);
    updater.emit('download-progress', { percent: -5 }); expect(service.status().progressPercent).toBe(0);
  });
});

describe('A5 only the installed app updates', () => {
  it('a development (unpackaged) run never touches the updater, even for Check now', async () => {
    const { service, updater } = make({ packaged: false });
    service.start(); await service.checkNow(); service.setEnabled(true); await settle();
    expect(updater.checks).toBe(0);
    expect(service.status()).toMatchObject({ state: 'unavailable' });
    expect(service.status().message).toMatch(/installed app/i);
  });
  it('a second Check now while one is running does not start another check', async () => {
    const { service, updater } = make();
    let release!: () => void; updater.gate = new Promise<void>(r => { release = r; });
    const a = service.checkNow(); const b = service.checkNow();
    release(); await Promise.all([a, b]);
    expect(updater.checks).toBe(1);
  });
});

describe('A6 status basics', () => {
  it('reports the running version and starts in a neutral state', () => {
    const { service } = make({ current: '1.4.2' });
    expect(service.status()).toMatchObject({ currentVersion: '1.4.2', enabled: true, availableVersion: null, progressPercent: null });
  });
});
