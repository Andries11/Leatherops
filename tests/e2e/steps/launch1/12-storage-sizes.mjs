// Settings > Diagnostics shows how much disk the database, the log files and the Backups folder use (#165).
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('Settings > Diagnostics shows the disk use of the database, the logs and the Backups folder, with no warning on a fresh install (#165)', async () => {
    await win.evaluate(() => { location.hash = '#/settings'; });
    await win.waitForSelector('#diag-storage:has-text("Disk use")');
    const text = await win.textContent('#diag-storage');
    assert.match(text, /database \d/); assert.match(text, /log files \d/); assert.match(text, /Backups folder \d/);
    assert.equal(await win.locator('#diag-warnings p').count(), 0, 'nothing is above a limit on a fresh install');
  });
}
