// App shell, window title, settings and the updates section
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, app, shot, step, userData } = t;

  await step('opens straight to the dashboard with New Quote visible (no login)', async () => {
    assert.equal(await win.textContent('h1'), 'Dashboard');
    assert.ok(await win.isVisible('a:has-text("+ New Quote")'));
    assert.equal(await win.locator('input[type=password]').count(), 0);
    await shot(win, '01-dashboard');
  });

  await step('saves business settings', async () => {
    await win.click('nav a:has-text("Business settings")');
    await win.fill('input[name=businessName]', 'Hide & Seek Leatherworks');
    await win.fill('input[name=salesPerson]', 'Sipho Dlamini');
    await win.fill('textarea[name=bankingDetails]', 'FNB 6200 0000 000');
    await win.click('button:has-text("Save settings")');
    await win.waitForSelector('.toast-ok:has-text("Settings saved")');
  });

  await step('the window title bar shows the app name AND version (#59)', async () => {
    const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
    const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    assert.ok(title.endsWith(`Leather Quoting System v${version}`), `the title bar should end with the name and version, but is "${title}"`);
  });

  await step('a FRESH install shows no "what\'s new" window', async () => {
    assert.equal(await win.locator('.modal').count(), 0);
    assert.equal(JSON.parse(readFileSync(join(userData, 'data', 'preferences.json'), 'utf8')).lastSeenVersion.length > 0, true, 'the current version was recorded silently');
  });

  await step('Settings has an Updates section: version, the switch, Check now, and a clear message (development runs cannot update)', async () => {
    await win.click('nav a:has-text("Business settings")');
    await win.waitForSelector('.updates');
    assert.match(await win.textContent('#update-version'), /^Version \d+\.\d+\.\d+$/);
    assert.equal(await win.isChecked('#update-toggle'), true, 'automatic updates are ON by default');
    await win.waitForSelector('#update-message:has-text("only work in the installed app")');
    assert.equal(await win.isDisabled('#update-check'), true);
  });
}
