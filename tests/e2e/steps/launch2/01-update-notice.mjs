// After an update the app says so and lists the changes
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, app, shot, step } = t;

  await step('after an update the app says so and lists the changes from the changelog shipped with it', async () => {
    await win.waitForSelector('.modal .whatsnew');
    assert.match(await win.textContent('.modal h2'), /^Updated to version \d+\.\d+\.\d+$/);
    assert.match(await win.textContent('.modal .whatsnew'), /updated from version 0\.1\.0/);
    const items = await win.locator('.modal .whatsnew li').allTextContents();
    assert.ok(items.length >= 1, 'at least one change is listed');
    const changelog = readFileSync('CHANGELOG.md', 'utf8');
    for (const item of items) assert.ok(changelog.includes(item), `"${item}" comes from CHANGELOG.md`);
    await shot(win, '07-whats-new');
    await win.click('.modal button:has-text("Got it")');
    await win.waitForSelector('.modal', { state: 'detached' });
  });
}
