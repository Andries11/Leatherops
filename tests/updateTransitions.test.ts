// Ticket #117 (PR #113 review): the update status must never contradict itself, whatever order updater events arrive in. Requirements:
//   T1 Hand-worked table: for each starting situation and each event, the resulting state is the one the design says (the table below).
//   T2 Invariants hold after EVERY step of EVERY event sequence up to length 3 (all events, including switching off/on and a check that times out):
//      - state "ready" only when a finished download exists and nothing newer is downloading; it then names that version and says 100 %.
//      - state "downloading" names the version being fetched and has a progress number.
//      - state "disabled" shows no version and no progress, unless the user pressed "Check now" while off.
//      - in every other state no version is claimed (nothing is downloading or ready).
//      - the message text matches the state.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '../src/infra/Logger';
import { AppPreferences } from '../src/main/AppPreferences';
import { UpdateService, UpdaterPort, UPDATE_CHECK_TIMEOUT_MS } from '../src/main/UpdateService';

class FakeUpdater extends EventEmitter implements UpdaterPort {
  autoDownload = false; autoInstallOnAppQuit = false; allowPrerelease = true; allowDowngrade = true;
  hang = false;
  async checkForUpdates() { if (this.hang) await new Promise(() => undefined); return null; }
}
const make = () => {
  const updater = new FakeUpdater();
  const prefs = new AppPreferences(join(mkdtempSync(join(tmpdir(), 'lq-tr-')), 'preferences.json'));
  const service = new UpdateService(updater, prefs, new Logger(null), { currentVersion: '0.2.0', isPackaged: true });
  return { updater, service };
};
const settle = () => new Promise(r => setTimeout(r, 0));
afterEach(() => { vi.useRealTimers(); });

type Ev = { name: string; apply: (m: ReturnType<typeof make>) => Promise<void> | void };
const EVENTS: Ev[] = [
  { name: 'available 0.3.0', apply: m => { m.updater.emit('update-available', { version: '0.3.0' }); } },
  { name: 'available 0.2.0 (not newer)', apply: m => { m.updater.emit('update-available', { version: '0.2.0' }); } },
  { name: 'not-available', apply: m => { m.updater.emit('update-not-available'); } },
  { name: 'progress 40', apply: m => { m.updater.emit('download-progress', { percent: 40 }); } },
  { name: 'downloaded 0.3.0', apply: m => { m.updater.emit('update-downloaded', { version: '0.3.0' }); } },
  { name: 'error', apply: m => { m.updater.emit('error', new Error('boom')); } },
  { name: 'switch off', apply: m => { m.service.setEnabled(false); } },
  { name: 'switch on', apply: async m => { m.service.setEnabled(true); await settle(); } },
];

function invariants(s: ReturnType<UpdateService['status']>, where: string) {
  const ok = ['disabled', 'idle', 'checking', 'downloading', 'ready', 'up-to-date', 'offline'];
  expect(ok, `${where}: unknown state ${s.state}`).toContain(s.state);
  if (s.state === 'ready') { expect(s.availableVersion, where).toMatch(/^\d+\.\d+\.\d+$/); expect(s.progressPercent, where).toBe(100); }
  if (s.state === 'downloading') { expect(s.availableVersion, where).toMatch(/^\d+\.\d+\.\d+$/); expect(typeof s.progressPercent, where).toBe('number'); }
  if (!['ready', 'downloading'].includes(s.state)) { expect(s.availableVersion, `${where}: no version may be claimed in ${s.state}`).toBeNull(); expect(s.progressPercent, where).toBeNull(); }
  const text: Record<string, RegExp> = { disabled: /switched off/i, idle: /waiting/i, checking: /checking/i, downloading: /downloading/i, ready: /ready/i, 'up-to-date': /latest version/i, offline: /offline|could not check/i };
  expect(s.message, `${where}: message does not match state ${s.state}`).toMatch(text[s.state]);
}

describe('T2 invariants over every event sequence up to length 3', () => {
  it('never contradicts itself', async () => {
    let sequences = 0;
    const run = async (seq: Ev[]) => {
      const m = make(); m.service.start(); await settle();
      invariants(m.service.status(), 'start');
      for (const ev of seq) { await ev.apply(m); invariants(m.service.status(), seq.map(e => e.name).join(' > ')); }
      sequences++;
    };
    for (const a of EVENTS) { await run([a]); for (const b of EVENTS) { await run([a, b]); for (const c of EVENTS) await run([a, b, c]); } }
    expect(sequences).toBe(8 + 64 + 512);
  }, 120_000);

  it('a check that times out never leaves a download or ready update contradicting the state', async () => {
    vi.useFakeTimers();
    const m = make(); m.updater.hang = true;
    void m.service.checkNow();
    m.updater.emit('update-available', { version: '0.3.0' }); m.updater.emit('download-progress', { percent: 10 });
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_TIMEOUT_MS + 10);
    invariants(m.service.status(), 'after timeout during a download');
  });
});

describe('T1 the table (starting situation, event, expected state)', () => {
  const start = async (how: 'fresh' | 'downloading' | 'ready' | 'off') => {
    const m = make(); m.service.start(); await settle();
    if (how === 'downloading' || how === 'ready') { m.updater.emit('update-available', { version: '0.3.0' }); m.updater.emit('download-progress', { percent: 40 }); }
    if (how === 'ready') m.updater.emit('update-downloaded', { version: '0.3.0' });
    if (how === 'off') m.service.setEnabled(false);
    return m;
  };
  const rows: [string, 'fresh' | 'downloading' | 'ready' | 'off', string, string][] = [
    ['fresh', 'fresh', 'not-available', 'up-to-date'],
    ['fresh', 'fresh', 'available 0.3.0', 'downloading'],
    ['fresh', 'fresh', 'available 0.2.0 (not newer)', 'up-to-date'],
    ['fresh', 'fresh', 'error', 'offline'],
    ['fresh', 'fresh', 'switch off', 'disabled'],
    ['downloading', 'downloading', 'progress 40', 'downloading'],
    ['downloading', 'downloading', 'downloaded 0.3.0', 'ready'],
    ['downloading', 'downloading', 'error', 'offline'],
    ['downloading', 'downloading', 'not-available', 'up-to-date'],
    ['downloading', 'downloading', 'switch off', 'disabled'],
    ['ready', 'ready', 'not-available', 'ready'],          // a finished download still installs on quit, so a later "no update" must not hide it
    ['ready', 'ready', 'error', 'ready'],
    ['ready', 'ready', 'switch off', 'disabled'],          // owner decision #81: off means off
    ['off', 'off', 'available 0.3.0', 'disabled'],         // ignored while off
    ['off', 'off', 'downloaded 0.3.0', 'disabled'],
    ['off', 'off', 'switch on', 'up-to-date'],
  ];
  it.each(rows)('%s + %s -> %s', async (_label, how, event, expected) => {
    const m = await start(how);
    await EVENTS.find(e => e.name === event)!.apply(m);
    expect(m.service.status().state).toBe(expected);
  });
});
