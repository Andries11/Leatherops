// Shared state and helpers for the end-to-end steps. A step file receives this object as `t`.
// `t.app`, `t.win` and `t.problems` always belong to the CURRENT launch (the runner replaces them on each restart).
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { _electron: electron } = require('playwright-core');
const electronPath = require('electron');

export function createHarness() {
  const shots = process.env.E2E_SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  const t = {
    userData: mkdtempSync(join(tmpdir(), 'lq-e2e-')),
    app: null, win: null, problems: [],
    async launch() {
      t.app = await electron.launch({ executablePath: electronPath, args: [resolve('.'), `--user-data-dir=${t.userData}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] });
      t.win = await t.app.firstWindow();
      t.problems = [];
      const problems = t.problems;
      t.win.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
      t.win.on('console', m => { if (['error', 'warning'].includes(m.type())) problems.push(`console.${m.type()}: ${m.text()}`); });
      await t.win.waitForSelector('h1');
    },
    shot: (win, name) => shots ? win.screenshot({ path: join(shots, `${name}.png`) }) : null,
    step: async (name, fn) => { try { await fn(); console.log('  ✓', name); } catch (e) { console.error('  ✗', name); throw e; } },
    stubSave: path => t.app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, path),
  };
  return t;
}
