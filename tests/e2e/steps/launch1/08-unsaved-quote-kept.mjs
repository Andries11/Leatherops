// A half-filled NEW quote survives a visit to another screen (#46)
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('a half-filled NEW quote survives a visit to another screen, and is cleared once saved (#46)', async () => {
    await win.click('nav a:has-text("Quotes")');
    await win.click('a:has-text("New quote")');
    await win.waitForSelector('#qb-customer');
    await win.selectOption('#qb-customer', { label: 'Thandi Nkosi — Nkosi Saddlery' });
    await win.fill('#qb-subject', 'Kept subject');
    await win.fill('.item-row input[aria-label=Item]', 'Strap');
    await win.fill('.item-row input[aria-label=Quantity]', '3');
    await win.fill('.item-row input[aria-label="Unit price"]', '12');
    await win.click('button:has-text("+ Add item")');
    await win.locator('.item-row').nth(1).locator('input[aria-label=Item]').fill('Buckle');
    // look at the product list, then come back to a new quote
    await win.click('nav a:has-text("Products")');
    await win.waitForSelector('h1:has-text("Products")');
    await win.click('nav a:has-text("Quotes")');
    await win.click('a:has-text("New quote")');
    await win.waitForSelector('#qb-customer');
    assert.equal(await win.inputValue('#qb-subject'), 'Kept subject', 'subject is back');
    assert.match(await win.evaluate(() => document.querySelector('#qb-customer').selectedOptions[0].textContent), /Thandi Nkosi/, 'customer is back');
    assert.equal(await win.locator('.item-row').count(), 2, 'both item rows are back');
    assert.equal(await win.locator('.item-row').nth(0).locator('input[aria-label=Item]').inputValue(), 'Strap');
    assert.equal(await win.locator('.item-row').nth(0).locator('input[aria-label=Quantity]').inputValue(), '3');
    assert.equal(await win.locator('.item-row').nth(0).locator('input[aria-label="Unit price"]').inputValue(), '12');
    assert.equal(await win.locator('.item-row').nth(1).locator('input[aria-label=Item]').inputValue(), 'Buckle');
    await win.waitForSelector('.totals-host:has-text("R36.00")');
    // saving it clears the remembered copy, so the next new quote starts blank
    await win.fill('.item-row >> nth=1 >> input[aria-label="Unit price"]', '5');
    await win.click('button:has-text("Save draft")');
    await win.waitForSelector('.toast-ok:has-text("saved")');
    await win.click('nav a:has-text("Products")');
    await win.waitForSelector('h1:has-text("Products")');
    await win.click('nav a:has-text("Quotes")');
    await win.click('a:has-text("New quote")');
    await win.waitForSelector('#qb-customer');
    assert.equal(await win.inputValue('#qb-subject'), '', 'after saving, a new quote starts blank');
  });
}
