// End-to-end test: launches the REAL Electron app and drives the real UI.
// Run: npm run build && node tests/e2e/e2e.mjs   (needs Playwright; on Linux use xvfb-run)
//
// The steps live in ONE FILE PER FEATURE under tests/e2e/steps/<launch>/NN-name.mjs and run in filename order inside one app launch.
// To test a new feature, ADD A NEW FILE (pick a number between its neighbours); do not append to an existing file, so pull requests
// do not collide. A step file exports `default async function (t)`; see tests/e2e/lib/harness.mjs for what `t` offers. See docs/STRUCTURE.md.
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createHarness } from './lib/harness.mjs';

const t = createHarness();
const stepsDir = new URL('./steps/', import.meta.url);

async function runLaunch(dir) {
  const folder = fileURLToPath(new URL(`${dir}/`, stepsDir));
  for (const file of readdirSync(folder).filter(f => f.endsWith('.mjs')).sort()) {
    const mod = await import(pathToFileURL(join(folder, file)).href);
    await mod.default(t);
  }
}
const finish = async (message) => { assert.deepEqual(t.problems, [], message); await t.app.close(); };

console.log('Launch 1');
await t.launch();
await runLaunch('launch1');
await finish('no console errors or CSP violations');

// Simulate an update: the user last saw an older version, so the next start is the first start after an update.
writeFileSync(join(t.userData, 'data', 'preferences.json'), JSON.stringify({ autoUpdate: true, lastSeenVersion: '0.1.0' }));
console.log('Launch 2 (restart: data must persist)');
await t.launch();
await runLaunch('launch2');
await finish('no console errors or CSP violations');

console.log('Launch 3 (the notice must not come back)');
await t.launch();
await runLaunch('launch3');
await finish('no console errors or CSP violations');
console.log('E2E passed');
