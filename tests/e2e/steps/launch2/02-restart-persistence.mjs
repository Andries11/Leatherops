// Data survives an application restart
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, shot, step } = t;

  await step('data survives an application restart', async () => {
    await win.click('nav a:has-text("Invoices")');
    await win.waitForSelector('tr:has-text("INV-000001"):has-text("Partially paid")');
    await win.click('nav a:has-text("Business settings")');
    await win.waitForSelector('input[name=businessName]');
    assert.equal(await win.inputValue('input[name=businessName]'), 'Hide & Seek Leatherworks');
    await win.click('nav a:has-text("Dashboard")');
    await win.waitForSelector('.card:has-text("Unpaid invoices")');
    assert.match(await win.textContent('.card:has-text("Unpaid invoices")'), /1/);
    await shot(win, '06-dashboard-after');
  });
}
