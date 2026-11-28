// Dashboard tiles (#88, owner decision): "Accepted (not started)" and "In production" are SEPARATE tiles, and completed quotes are in neither.
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('the dashboard shows "Accepted (not started)" and "In production" as separate tiles; completed quotes are in neither (#88)', async () => {
    const call = async (svc, method, ...args) => { const r = await win.evaluate(([s, m, a]) => window.lq.call(s, m, ...a), [svc, method, args]); assert.ok(r.ok, JSON.stringify(r)); return r.value; };
    const tile = async label => Number(await win.locator('.cards .card', { has: win.locator('.muted', { hasText: new RegExp(`^${label.replace(/[()]/g, '\\$&')}$`) }) }).locator('.card-n').textContent());
    const showDashboard = async () => {                                     // leave and come back so the page is built again
      await win.evaluate(() => { location.hash = '#/quotes'; }); await win.waitForSelector('h1:has-text("Quotes")');
      await win.evaluate(() => { location.hash = '#/dashboard'; }); await win.waitForSelector('.cards .card');
    };

    await showDashboard();
    assert.equal(await win.locator('.cards .card').count(), 5, 'five tiles: draft, awaiting, accepted, in production, unpaid');
    const labels = await win.locator('.cards .card .muted').allTextContents();
    assert.ok(labels.includes('Accepted (not started)') && labels.includes('In production'), `tile labels: ${labels.join(' | ')}`);
    assert.ok(!labels.some(l => l.includes('/')), 'no combined "Accepted / in production" tile any more');
    const accepted0 = await tile('Accepted (not started)'), production0 = await tile('In production');

    const c = await call('CustomerService', 'create', { name: 'Tile Customer', companyName: '', phone: '', email: '', billingAddress: '1 Tile Rd', shippingAddress: '' });
    const q = await call('QuoteService', 'createDraft', { customerId: c.id, quoteDate: '2026-11-28', expiryDate: null, subject: 'Tiles', productionValue: '1', productionUnit: 'days', discountType: 'NONE', discountValue: '0', notes: '', terms: '',
      items: [{ productId: null, name: 'Strap', description: '', unitLabel: 'each', quantity: '1', unitPrice: '10' }] });
    await call('QuoteService', 'issue', q.id);
    await call('QuoteService', 'changeStatus', q.id, 'ACCEPTED');
    await showDashboard();
    assert.equal(await tile('Accepted (not started)'), accepted0 + 1, 'an accepted quote that has not started shows under Accepted');
    assert.equal(await tile('In production'), production0, 'and NOT under In production');

    await call('QuoteService', 'changeStatus', q.id, 'IN_PRODUCTION');
    await showDashboard();
    assert.equal(await tile('Accepted (not started)'), accepted0, 'once started it leaves Accepted');
    assert.equal(await tile('In production'), production0 + 1, 'and shows under In production');

    await call('QuoteService', 'changeStatus', q.id, 'COMPLETED');
    await showDashboard();
    assert.equal(await tile('Accepted (not started)'), accepted0, 'a completed quote is not under Accepted');
    assert.equal(await tile('In production'), production0, 'and not under In production');
  });
}
