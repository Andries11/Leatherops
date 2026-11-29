// Ticket #118 (PR #113 review): switching updates off while a download is running. electron-updater can only cancel a download that was started with its
// own cancellation token, and with autoDownload on (our design, proven in the real v0.3.0 -> v0.4.0 update) that token is not ours. So the app does what it can,
// and these tests pin that behaviour at the event level. Requirements:
//   C1 install-on-quit is cleared the moment updates are switched off, BEFORE any later event, and no later updater event can turn it back on.
//   C2 Events arriving after switch-off (progress, available, downloaded, error, not-available) change nothing the user sees.
//   C3 Switching off and on repeatedly does not add event listeners (no leaks, no duplicated handling).
//   C4 A download that finishes after switch-off never becomes "ready".
//   C5 The limit is written down (docs/DECISIONS.md): an already running download cannot be cancelled; it is ignored and not installed.
import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/infra/Logger';
import { AppPreferences } from '../src/main/AppPreferences';
import { UpdateService, UpdaterPort } from '../src/main/UpdateService';

class FakeUpdater extends EventEmitter implements UpdaterPort {
  autoDownload = false; autoInstallOnAppQuit = false; allowPrerelease = true; allowDowngrade = true;
  async checkForUpdates() { return null; }
}
const settle = () => new Promise(r => setTimeout(r, 0));
async function downloading() {
  const updater = new FakeUpdater();
  const service = new UpdateService(updater, new AppPreferences(join(mkdtempSync(join(tmpdir(), 'lq-cn-')), 'preferences.json')), new Logger(null), { currentVersion: '0.2.0', isPackaged: true });
  service.start(); await settle();
  updater.emit('update-available', { version: '0.3.0' }); updater.emit('download-progress', { percent: 30 });
  expect(service.status().state).toBe('downloading');
  return { updater, service };
}

describe('switching off during a download (#118)', () => {
  it('C1 install-on-quit is cleared at once and stays cleared whatever the updater says next', async () => {
    const { updater, service } = await downloading();
    service.setEnabled(false);
    expect(updater.autoInstallOnAppQuit).toBe(false);                         // already false before any further event
    for (const [ev, arg] of [['download-progress', { percent: 99 }], ['update-available', { version: '0.4.0' }], ['update-downloaded', { version: '0.3.0' }], ['update-not-available', undefined], ['checking-for-update', undefined]] as const) {
      updater.emit(ev, arg);
      expect(updater.autoInstallOnAppQuit, `after ${ev}`).toBe(false);
    }
  });
  it('C2 later events change nothing the user sees', async () => {
    const { updater, service } = await downloading();
    const off = service.setEnabled(false);
    for (const [ev, arg] of [['download-progress', { percent: 60 }], ['update-available', { version: '0.4.0' }], ['update-downloaded', { version: '0.3.0' }], ['update-not-available', undefined], ['error', new Error('x')]] as const) updater.emit(ev, arg);
    expect(service.status()).toEqual(off);
  });
  it('C3 switching off and on ten times adds no listeners', async () => {
    const { updater, service } = await downloading();
    const counts = () => updater.eventNames().map(n => `${String(n)}:${updater.listenerCount(n)}`).sort();
    const before = counts();
    for (let i = 0; i < 10; i++) { service.setEnabled(false); service.setEnabled(true); await settle(); }
    expect(counts()).toEqual(before);
  });
  it('C4 a download that finishes after switch-off never becomes ready', async () => {
    const { updater, service } = await downloading();
    service.setEnabled(false);
    updater.emit('update-downloaded', { version: '0.3.0' });
    expect(service.status().state).toBe('disabled');
    expect(service.status().availableVersion).toBeNull();
  });
  it('C5 the limit is written down', () => {
    expect(readFileSync('docs/DECISIONS.md', 'utf8')).toMatch(/running download[\s\S]{0,500}cannot be cancelled/i);
  });
});
