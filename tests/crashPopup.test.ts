// Ticket #99: after a run that did not close properly, the owner sees a plain message that points to Settings > Diagnostics.
//   P1 The message is friendly (no jargon, says data is safe) and names the exact path "Settings", "Diagnostics", "Save diagnostics file".
//   P2 The button text it names really exists on the Settings screen.
//   P3 The start-up code shows it only when RunMarker reports a crash, and never waits for it (start-up is not blocked).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { previousRunCrashedMessage } from '../src/main/startupMessage';

describe('crash popup (#99)', () => {
  it('P1 says what happened and where to find the diagnostics file', () => {
    const m = previousRunCrashedMessage();
    expect(m.message).toMatch(/did not close properly/);
    expect(m.detail).toMatch(/safe/);
    expect(m.detail).toContain('Settings'); expect(m.detail).toContain('Diagnostics'); expect(m.detail).toContain('Save diagnostics file');
    expect(`${m.message} ${m.detail}`).not.toMatch(/exception|stack|null|undefined/i);
  });
  it('P2 the named button exists in the UI', () => {
    expect(readFileSync('src/ui/js/views/DiagnosticsPanel.ts', 'utf8')).toContain('Save diagnostics file');
  });
  it('P3 is shown only after a crash and is not awaited', () => {
    const main = readFileSync('src/main/main.ts', 'utf8').replace(/\r\n/g, '\n');
    expect(main).toMatch(/if \(crashed\) \{ const m = previousRunCrashedMessage\(\); void dialog\.showMessageBox/);
  });
});
