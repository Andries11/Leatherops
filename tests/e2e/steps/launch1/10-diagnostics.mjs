// Diagnostics (#97): screens opened and actions used are written to the local log by name only; the Settings > Diagnostics panel shows them; no customer name is ever in the log.
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('opening screens and using an action is recorded in the diagnostics viewer, with no customer details (#97)', async () => {
    const call = async (svc, method, ...args) => { const r = await win.evaluate(([s, m, a]) => window.lq.call(s, m, ...a), [svc, method, args]); assert.ok(r.ok, JSON.stringify(r)); return r.value; };
    await win.evaluate(() => { location.hash = '#/customers'; }); await win.waitForSelector('h1:has-text("Customers")');
    await call('CustomerService', 'create', { name: 'Zanele Diagnostics', companyName: '', phone: '0825559876', email: 'zanele@example.com', billingAddress: '9 Secret Rd', shippingAddress: '' });
    await win.evaluate(() => { location.hash = '#/settings'; }); await win.waitForSelector('h1:has-text("Business settings")');
    await win.waitForSelector('#diag-rows tr');
    const rows = (await win.locator('#diag-rows tr').allTextContents()).join('\n');
    assert.match(rows, /nav:customers/, `the customers screen visit is listed:\n${rows}`);
    assert.match(rows, /action:CustomerService\.create/, `the create action is listed (name only):\n${rows}`);
    for (const secret of ['Zanele', '0825559876', 'zanele@example.com', 'Secret Rd']) assert.ok(!rows.includes(secret), `the viewer must not show "${secret}"`);

    await win.selectOption('#diag-level', 'ERROR');
    await win.waitForTimeout(300);
    assert.ok(!(await win.locator('#diag-rows').textContent()).includes('nav:customers'), 'the Errors filter hides normal lines');
    await win.selectOption('#diag-level', '');

    const bundle = await win.evaluate(async () => (await window.lq.call('DiagnosticsService', 'recent', { limit: 500 })).value.map(r => `${r.message} ${r.detail}`).join('\n'));
    for (const secret of ['Zanele', '0825559876', 'zanele@example.com', 'Secret Rd']) assert.ok(!bundle.includes(secret), `the log must not contain "${secret}"`);
    assert.ok(await win.locator('#diag-export').isVisible(), 'the Save diagnostics file button is there');
  });
}
