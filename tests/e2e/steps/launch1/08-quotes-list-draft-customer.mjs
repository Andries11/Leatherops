// Quotes list shows the customer for draft quotes (#56)
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('the quotes list shows the customer for DRAFT quotes too (#56)', async () => {
    const call = async (svc, method, ...args) => { const r = await win.evaluate(([s, m, a]) => window.lq.call(s, m, ...a), [svc, method, args]); assert.ok(r.ok, JSON.stringify(r)); return r.value; };
    const c = await call('CustomerService', 'create', { name: 'Draft Customer', companyName: '', phone: '', email: '', billingAddress: '2 New Rd', shippingAddress: '' });
    const q = await call('QuoteService', 'createDraft', { customerId: c.id, quoteDate: '2026-11-28', expiryDate: null, subject: 'List check', productionValue: '1', productionUnit: 'days', discountType: 'NONE', discountValue: '0', notes: '', terms: '',
      items: [{ productId: null, name: 'Strap', description: '', unitLabel: 'each', quantity: '1', unitPrice: '10' }] });
    await win.evaluate(() => { location.hash = '#/quotes'; });
    await win.waitForSelector(`tr:has-text("${q.quoteNumber}")`);
    const row = win.locator(`tr:has-text("${q.quoteNumber}")`);
    assert.match(await row.textContent(), /Draft Customer/, 'a draft row names its customer');
  });
}
