// Ticket #122 (PR #113 review): the crash marker must survive a REAL hard termination and the known false-positive window must be written down.
//   K1 A separate process that starts the marker and is then killed (SIGKILL on Linux, TerminateProcess on Windows) leaves it behind, so the next start reports a crash.
//   K2 A separate process that starts the marker and ends it normally leaves nothing behind.
//   K3 docs/DIAGNOSTICS.md documents the false-positive window (a Windows shutdown or log-off that skips the quit event).
import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RunMarker } from '../src/infra/RunMarker';

const moduleUrl = pathToFileURL(resolve('src/infra/RunMarker.ts')).href;
/** Runs a tiny program in its own process: begin the marker, say "ready", then either wait forever or end it and exit. */
function child(file: string, endNormally: boolean) {
  const code = `import { RunMarker } from ${JSON.stringify(moduleUrl)}; const m = new RunMarker(${JSON.stringify(file)}); m.begin(); ${endNormally ? 'm.end(); console.log("done");' : 'console.log("ready"); setInterval(() => {}, 1000);'}`;
  return spawn(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
}
const waitFor = (c: ReturnType<typeof child>, word: string) => new Promise<void>((ok, bad) => {
  let out = ''; c.stdout!.on('data', d => { out += d; if (out.includes(word)) ok(); }); c.stderr!.on('data', d => { out += d; });
  c.on('exit', () => { if (!out.includes(word)) bad(new Error(`child ended without "${word}": ${out}`)); else ok(); });
});

describe('crash marker with a real second process (#122)', () => {
  it('K1 a killed process leaves the marker, so the next start reports a crash', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'lq-mk-')), 'running.marker');
    const c = child(file, false); await waitFor(c, 'ready');
    expect(existsSync(file)).toBe(true);
    const exited = new Promise(r => c.on('exit', r)); c.kill('SIGKILL'); await exited;
    expect(new RunMarker(file).begin()).toBe(true);
  }, 60_000);

  it('K2 a process that quits normally leaves nothing behind', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'lq-mk-')), 'running.marker');
    const c = child(file, true); await waitFor(c, 'done');
    await new Promise(r => setTimeout(r, 200));
    expect(existsSync(file)).toBe(false);
    expect(new RunMarker(file).begin()).toBe(false);
  }, 60_000);

  it('K3 the false-positive window is documented', () => {
    expect(readFileSync('docs/DIAGNOSTICS.md', 'utf8')).toMatch(/false.positive[\s\S]{0,400}shutdown/i);
  });
});
