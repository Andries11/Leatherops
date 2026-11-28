// The what's new window is shown only once
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('the "what\'s new" window is shown only once', async () => {
    await win.waitForTimeout(800);   // give it time to (wrongly) appear
    assert.equal(await win.locator('.modal').count(), 0);
  });
}
