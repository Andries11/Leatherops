// The exposed bridge cannot reach internals
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('the exposed bridge cannot reach internals', async () => {
    const r = await win.evaluate(() => window.lq.call('BackupService', 'restoreBackup', '/etc/passwd'));
    assert.deepEqual(r, { ok: false, message: 'Unknown operation.' });
    assert.equal(await win.evaluate(() => typeof window.require), 'undefined');
    assert.equal(await win.evaluate(() => typeof window.process), 'undefined');
  });
}
