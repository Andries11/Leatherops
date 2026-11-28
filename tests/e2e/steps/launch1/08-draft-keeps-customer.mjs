// A draft keeps its customer when the customer is deactivated
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('a draft keeps its customer when that customer is later deactivated; new quotes do not offer inactive customers (#52)', async () => {
    const call = async (svc, method, ...args) => { const r = await win.evaluate(([s, m, a]) => window.lq.call(s, m, ...a), [svc, method, args]); assert.ok(r.ok, JSON.stringify(r)); return r.value; };
    const c = await call('CustomerService', 'create', { name: 'Retired Rider', companyName: 'Retired Co', phone: '', email: '', billingAddress: '1 Old Rd', shippingAddress: '' });
    const q = await call('QuoteService', 'createDraft', { customerId: c.id, quoteDate: '2026-11-28', expiryDate: null, subject: 'Kept', productionValue: '1', productionUnit: 'days', discountType: 'NONE', discountValue: '0', notes: '', terms: '',
      items: [{ productId: null, name: 'Strap', description: '', unitLabel: 'each', quantity: '1', unitPrice: '10' }] });
    await call('CustomerService', 'deactivate', c.id);
    await win.evaluate(id => { location.hash = `#/quotes/${id}/edit`; }, q.id);
    await win.waitForSelector('#qb-customer');
    const chosen = async () => win.evaluate(() => document.querySelector('#qb-customer').selectedOptions[0].textContent);
    assert.match(await chosen(), /Retired Rider/, 'the draft still shows its customer');
    assert.match(await chosen(), /inactive/i, 'and says the customer is inactive');
    await win.click('button:has-text("Save draft")');
    await win.waitForSelector('.toast-ok:has-text("saved")');
    assert.equal((await call('QuoteService', 'get', q.id)).customerId, c.id, 'saving did not wipe the customer');
    await win.evaluate(() => { location.hash = '#/quotes/new'; });
    await win.waitForSelector('#qb-customer');
    assert.equal(await win.locator('#qb-customer option', { hasText: 'Retired Rider' }).count(), 0, 'a NEW quote does not offer the inactive customer');
  });
}
