// Ticket #141, owner request: "add a test for the two missed releases case". Requirements:
//   M1 A user on 0.4.0 whose app is updated straight to 0.6.0 (0.5.0 and 0.6.0 came out while the app was open) sees BOTH versions, each with its own notes,
//      newest first, and NOT the version they already had. The update is announced as "from 0.4.0 to 0.6.0".
//   M2 Missing exactly one release shows just that one; many missed releases show all of them.
//   M3 Releases with plain-language notes and releases with only commit-style lines can be mixed; each is shown in its friendly form.
//   M4 If the packaged changelog lacks an in-between version, the versions it does have are still shown (nothing breaks).
//   M5 The window shows once: after acknowledging, and after a restart, nothing more is pending.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppPreferences } from '../src/main/AppPreferences';
import { WhatsNewService } from '../src/main/WhatsNewService';

const entry = (v: string, date: string, lines: string[], plain: string[] = []) =>
  `## v${v} - ${date}\n\n${plain.length ? `**What's new for you**\n\n${plain.map(p => `- ${p}`).join('\n')}\n\n**Technical changes**\n\n` : ''}${lines.map(l => `- ${l}`).join('\n')}\n`;
const CHANGELOG = (parts: string[]) => `# Changelog\n\n${parts.join('\n')}`;
const prefsAt = (dir: string) => new AppPreferences(join(dir, 'preferences.json'));
function userOn(lastSeen: string, current: string, changelog: string) {
  const dir = mkdtempSync(join(tmpdir(), 'lq-miss-'));
  writeFileSync(join(dir, 'preferences.json'), JSON.stringify({ autoUpdate: true, lastSeenVersion: lastSeen }));
  return { dir, service: new WhatsNewService(prefsAt(dir), () => changelog, current, true) };
}

const V4 = entry('0.4.0', '2026-11-28', ['feat: old thing (#1)'], ['Old thing everyone already saw.']);
const V5 = entry('0.5.0', '2026-12-05', ['feat: second (#2)'], ['Second release: you can do the second thing.']);
const V6 = entry('0.6.0', '2026-12-12', ['fix: third (#3)'], ['Third release: the third thing is fixed.']);

describe('M1 two missed releases', () => {
  it('shows both versions, newest first, each with its own notes, and not the version already seen', () => {
    const { service } = userOn('0.4.0', '0.6.0', CHANGELOG([V6, V5, V4]));
    const info = service.pending()!;
    expect(info.fromVersion).toBe('0.4.0'); expect(info.toVersion).toBe('0.6.0');
    expect(info.entries.map(e => e.version)).toEqual(['0.6.0', '0.5.0']);
    expect(info.entries[0]).toMatchObject({ date: '2026-12-12', changes: ['Third release: the third thing is fixed.'] });
    expect(info.entries[1]).toMatchObject({ date: '2026-12-05', changes: ['Second release: you can do the second thing.'] });
    expect(JSON.stringify(info)).not.toContain('Old thing');
  });
});

describe('M2 one missed release and many', () => {
  it('exactly one missed release shows just that one', () => {
    const info = userOn('0.5.0', '0.6.0', CHANGELOG([V6, V5, V4])).service.pending()!;
    expect(info.entries.map(e => e.version)).toEqual(['0.6.0']);
  });
  it('ten missed releases show all ten, newest first', () => {
    const parts = Array.from({ length: 10 }, (_, i) => entry(`0.${20 - i}.0`, '2027-01-01', [`feat: change ${20 - i} (#${i})`], [`Change number ${20 - i}.`]));
    const info = userOn('0.10.0', '0.20.0', CHANGELOG([...parts, entry('0.10.0', '2026-12-31', ['feat: old'], ['Old.'])])).service.pending()!;
    expect(info.entries.map(e => e.version)).toEqual(Array.from({ length: 10 }, (_, i) => `0.${20 - i}.0`));
  });
});

describe('M3 plain-language and commit-style releases can be mixed', () => {
  it('each release is shown in its friendly form', () => {
    const v5commits = entry('0.5.0', '2026-12-05', ['feat: Add a Support screen (#40)', 'docs: update the readme', 'fix: correct invoice due dates (#41)']);
    const info = userOn('0.4.0', '0.6.0', CHANGELOG([V6, v5commits, V4])).service.pending()!;
    expect(info.entries[0].changes).toEqual(['Third release: the third thing is fixed.']);
    expect(info.entries[1].changes).toEqual(['Add a Support screen', 'Correct invoice due dates']);     // prefixes and ticket numbers removed, docs line hidden
  });
});

describe('M4 a changelog that lacks an in-between version', () => {
  it('still shows the versions it has', () => {
    const info = userOn('0.4.0', '0.6.0', CHANGELOG([V6, V4])).service.pending()!;
    expect(info.fromVersion).toBe('0.4.0'); expect(info.toVersion).toBe('0.6.0');
    expect(info.entries.map(e => e.version)).toEqual(['0.6.0']);
  });
});

describe('M5 shown once', () => {
  it('after acknowledging, and after a restart, nothing is pending', () => {
    const { dir, service } = userOn('0.4.0', '0.6.0', CHANGELOG([V6, V5, V4]));
    expect(service.pending()).not.toBeNull();
    service.acknowledge();
    expect(service.pending()).toBeNull();
    expect(new WhatsNewService(prefsAt(dir), () => CHANGELOG([V6, V5, V4]), '0.6.0', true).pending()).toBeNull();   // a fresh start of the same version
  });
});
