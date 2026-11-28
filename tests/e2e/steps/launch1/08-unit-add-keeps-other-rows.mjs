// Adding a unit on one line must not change the unit already chosen on the other lines (review comment on PR #61, ticket #75)
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step } = t;

  await step('adding a unit on one line keeps the other lines\' units, and every line offers the new unit (#75)', async () => {
    await win.evaluate(() => { location.hash = '#/quotes/new'; });
    await win.waitForSelector('#qb-customer');
    await win.click('button:has-text("+ Add item")');
    assert.equal(await win.locator('.item-row').count(), 2);
    const unit = i => win.locator('.item-row').nth(i).locator('select[aria-label=Unit]');
    await unit(1).selectOption('pair');
    await unit(0).selectOption({ label: 'Add unit…' });
    await win.fill('.modal input[name=unit]', 'bundle');
    await win.click('.modal button:has-text("Add unit")');
    assert.equal(await unit(0).inputValue(), 'bundle', 'the line where it was added shows the new unit');
    assert.equal(await unit(1).inputValue(), 'pair', 'the other line keeps its own unit');
    assert.ok((await unit(1).locator('option').allTextContents()).map(x => x.trim()).includes('bundle'), 'the other line also offers the new unit');
    // cancelling on the second line leaves its unit alone too
    await unit(1).selectOption({ label: 'Add unit…' });
    await win.click('.modal button:has-text("Cancel")');
    assert.equal(await unit(1).inputValue(), 'pair');
    assert.equal(await unit(0).inputValue(), 'bundle');
    // Leave nothing behind: the app remembers an unsaved quote (#46), so put the form back to ONE blank line before the next step starts.
    await win.locator('.item-row').nth(1).locator('button[aria-label="Remove item"]').click();
    await unit(0).selectOption('each');
    await win.locator('.item-row').nth(0).locator('input[aria-label=Item]').fill('');
    await win.locator('.item-row').nth(0).locator('input[aria-label="Unit price"]').fill('');
    assert.equal(await win.locator('.item-row').count(), 1);
  });
}
