// Building a quote: defaults, units, item list, inline customer, validation
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, shot, step } = t;

  await step('builds a quote: product fills defaults, discount calculates, totals come from the service', async () => {
    await win.click('nav a:has-text("Dashboard")');
    await win.click('a:has-text("+ New Quote")');
    await win.waitForSelector('#qb-customer');
    await win.selectOption('#qb-customer', { label: 'Thandi Nkosi — Nkosi Saddlery' });
    await win.fill('.item-row input[aria-label=Item]', 'Leather Belt');
    assert.equal(await win.inputValue('.item-row input[aria-label="Unit price"]'), '450.00');
    assert.equal(await win.inputValue('#qb-productionValue'), '14');
    await win.fill('.item-row input[aria-label=Quantity]', '10');
    await win.selectOption('#qb-discountType', 'PERCENT');
    await win.fill('#qb-discountValue', '10');
    await win.waitForSelector('.totals-host:has-text("R4,050.00")');
    assert.match(await win.textContent('.totals-host'), /R4,500\.00/);
    await win.click('button:has-text("+ Add item")');
    assert.equal(await win.locator('.item-row').count(), 2);
    await win.click('.item-row:nth-child(2) button[aria-label="Remove item"]');
    assert.equal(await win.locator('.item-row').count(), 1);
    await shot(win, '03-quote-builder');
  });

  await step('item list (#53): the heading says "Price per unit"; Unit is a dropdown with the usual units, and "Add unit…" LAST adds a new one', async () => {
    assert.match(await win.textContent('.item-head'), /Price per unit/);
    const unit = win.locator('.item-row select[aria-label=Unit]');
    assert.equal(await unit.count(), 1, 'Unit is a dropdown (select), not a text box');
    assert.equal(await unit.inputValue(), 'each', 'the product\'s own unit is selected');
    const labels = async () => (await unit.locator('option').allTextContents()).map(t => t.trim());
    let opts = await labels();
    for (const u of ['each', 'pair', 'm']) assert.ok(opts.includes(u), `"${u}" is offered`);
    assert.equal(opts[opts.length - 1], 'Add unit…', 'the add choice is the last entry');
    await unit.selectOption({ label: 'Add unit…' });          // cancelling keeps the previous unit
    await win.click('.modal button:has-text("Cancel")');
    assert.equal(await unit.inputValue(), 'each');
    await unit.selectOption({ label: 'Add unit…' });
    await win.fill('.modal input[name=unit]', 'bolt');
    await win.click('.modal button:has-text("Add unit")');
    assert.equal(await unit.inputValue(), 'bolt', 'the new unit is selected');
    opts = await labels();
    assert.ok(opts.includes('bolt'));
    assert.equal(opts[opts.length - 1], 'Add unit…', 'still last after adding');
    await unit.selectOption('each');
    await shot(win, '03c-unit-dropdown');
  });

  await step('item list: the heading says Price; the remove button is hidden for ONE item and is a white button with a red dustbin (no X) for two or more', async () => {
    const head = await win.textContent('.item-head');
    assert.match(head, /Price/); assert.doesNotMatch(head, /\bRate\b/);
    assert.equal(await win.locator('.item-row').count(), 1);
    assert.equal(await win.locator('.item-row button[aria-label="Remove item"]').first().isVisible(), false, 'no remove button with a single item');
    await win.click('button:has-text("+ Add item")');
    assert.equal(await win.locator('.item-row').count(), 2);
    const buttons = win.locator('.item-row button[aria-label="Remove item"]');
    assert.equal(await buttons.count(), 2);
    for (let i = 0; i < 2; i++) {
      const b = buttons.nth(i);
      assert.equal(await b.isVisible(), true, `remove button ${i + 1} is visible with two items`);
      assert.equal((await b.textContent()).trim(), '', 'no X or any other text in the button');
      assert.equal(await b.locator('svg').count(), 1, 'it holds a dustbin icon');
      const look = await b.evaluate(el => { const cs = getComputedStyle(el); return { bg: cs.backgroundColor, color: cs.color }; });
      assert.equal(look.bg, 'rgb(255, 255, 255)', 'white button');
      const [r, g, bl] = look.color.match(/\d+/g).map(Number);
      assert.ok(r >= 150 && g <= 90 && bl <= 90, `the icon is red, but its colour is ${look.color}`);
    }
    await shot(win, '03b-item-dustbin');
    await buttons.nth(1).click();
    assert.equal(await win.locator('.item-row').count(), 1);
    assert.equal(await win.locator('.item-row button[aria-label="Remove item"]').first().isVisible(), false, 'hidden again with one item');
  });

  await step('adds a customer inline without losing the quote being built', async () => {
    await win.click('button:has-text("+ New")');
    await win.fill('.modal input[name=name]', 'Inline Customer');
    await win.click('.modal button:has-text("Save customer")');
    await win.waitForSelector('.toast-ok:has-text("Customer added")');
    assert.equal(await win.inputValue('.item-row input[aria-label=Item]'), 'Leather Belt');
    assert.equal(await win.inputValue('#qb-discountValue'), '10');
    await win.selectOption('#qb-customer', { label: 'Thandi Nkosi — Nkosi Saddlery' });
  });

  await step('shows a friendly error and keeps the data when the input is invalid', async () => {
    await win.fill('.item-row input[aria-label=Quantity]', '0');
    await win.waitForSelector('.hint-error');
    await win.click('button:has-text("Save draft")');
    await win.waitForSelector('.toast-err:has-text("greater than zero")');
    await win.fill('.item-row input[aria-label=Quantity]', '10');
    await win.waitForSelector('.totals-host:has-text("R4,050.00")');
  });
}
