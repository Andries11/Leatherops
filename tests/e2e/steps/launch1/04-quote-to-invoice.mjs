// Issue a quote, accept it, convert to an invoice, record payment
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, shot, step } = t;

  await step('issues the quote, locking it', async () => {
    await win.click('.actions button:has-text("Issue quote")');
    await win.click('.modal button:has-text("Issue quote")');
    await win.waitForSelector('h1:has-text("QT-000001")');
    assert.match(await win.textContent('h1'), /Issued/);
    assert.equal(await win.locator('a:has-text("Edit draft")').count(), 0);
    assert.match(await win.textContent('main'), /R4,050\.00/);
    await shot(win, '04-quote-detail');
  });

  await step('accepts the quote and converts it to an invoice with identical values', async () => {
    await win.click('button:has-text("Mark accepted")');
    await win.waitForSelector('h1:has-text("Accepted")');
    await win.click('button:has-text("Convert to invoice")');
    await win.waitForSelector('h1:has-text("INV-000001")');
    await win.waitForTimeout(300); // give any stale re-render time to (wrongly) appear
    assert.equal(await win.locator('main h1').count(), 1, 'only the invoice screen is shown (no stacked views)');
    const text = await win.textContent('main');
    assert.match(text, /Balance due\s*R4,050\.00/);
    assert.match(text, /Discount\s*\(-\) R450\.00/);
    await shot(win, '05-invoice');
  });

  await step('issues the invoice and records a partial payment', async () => {
    await win.click('button:has-text("Issue invoice")');
    await win.waitForSelector('h1:has-text("Issued")');
    await win.click('button:has-text("Record payment")');
    await win.fill('.modal input[name=amount]', '1000');
    await win.click('.modal button:has-text("Save")');
    await win.waitForSelector('h1:has-text("Partially paid")');
    assert.match(await win.textContent('main'), /Balance due\s*R3,050\.00/);
  });
}
