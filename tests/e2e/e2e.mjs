// End-to-end test: launches the REAL Electron app and drives the real UI.
// Run: npm run build && node tests/e2e/e2e.mjs   (needs Playwright; on Linux use xvfb-run)
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { _electron: electron } = require('playwright-core');
const electronPath = require('electron');
const shots = process.env.E2E_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'lq-e2e-'));

async function launch() {
  const app = await electron.launch({ executablePath: electronPath, args: [resolve('.'), `--user-data-dir=${userData}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] });
  const win = await app.firstWindow();
  const problems = [];
  win.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
  win.on('console', m => { if (['error', 'warning'].includes(m.type())) problems.push(`console.${m.type()}: ${m.text()}`); });
  await win.waitForSelector('h1');
  return { app, win, problems };
}
const shot = (win, name) => shots ? win.screenshot({ path: join(shots, `${name}.png`) }) : null;
const step = async (name, fn) => { try { await fn(); console.log('  ✓', name); } catch (e) { console.error('  ✗', name); throw e; } };

console.log('Launch 1');
let { app, win, problems } = await launch();

await step('opens straight to the dashboard with New Quote visible (no login)', async () => {
  assert.equal(await win.textContent('h1'), 'Dashboard');
  assert.ok(await win.isVisible('a:has-text("+ New Quote")'));
  assert.equal(await win.locator('input[type=password]').count(), 0);
  await shot(win, '01-dashboard');
});

await step('saves business settings', async () => {
  await win.click('nav a:has-text("Business settings")');
  await win.fill('input[name=businessName]', 'Hide & Seek Leatherworks');
  await win.fill('input[name=salesPerson]', 'Sipho Dlamini');
  await win.fill('textarea[name=bankingDetails]', 'FNB 6200 0000 000');
  await win.click('button:has-text("Save settings")');
  await win.waitForSelector('.toast-ok:has-text("Settings saved")');
});

await step('the window title bar shows the app name AND version (#59)', async () => {
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
  assert.ok(title.endsWith(`Leather Quoting System v${version}`), `the title bar should end with the name and version, but is "${title}"`);
});

await step('a FRESH install shows no "what\'s new" window', async () => {
  assert.equal(await win.locator('.modal').count(), 0);
  assert.equal(JSON.parse(readFileSync(join(userData, 'data', 'preferences.json'), 'utf8')).lastSeenVersion.length > 0, true, 'the current version was recorded silently');
});

await step('Settings has an Updates section: version, the switch, Check now, and a clear message (development runs cannot update)', async () => {
  await win.click('nav a:has-text("Business settings")');
  await win.waitForSelector('.updates');
  assert.match(await win.textContent('#update-version'), /^Version \d+\.\d+\.\d+$/);
  assert.equal(await win.isChecked('#update-toggle'), true, 'automatic updates are ON by default');
  await win.waitForSelector('#update-message:has-text("only work in the installed app")');
  assert.equal(await win.isDisabled('#update-check'), true);
});

await step('creates a customer', async () => {
  await win.click('nav a:has-text("Customers")');
  await win.click('button:has-text("New customer")');
  await win.fill('.modal input[name=name]', 'Thandi Nkosi');
  await win.fill('.modal input[name=companyName]', 'Nkosi Saddlery');
  await win.fill('.modal textarea[name=billingAddress]', '12 Tannery Rd\nPaarl');
  await win.click('.modal button:has-text("Save")');
  await win.waitForSelector('td:has-text("Thandi Nkosi")');
});

await step('creates a product and a material with a recipe', async () => {
  await win.click('nav a:has-text("Materials")');
  await win.click('button:has-text("New material")');
  await win.fill('.modal input[name=name]', 'Veg-tan hide');
  await win.fill('.modal input[name=currentUnitCost]', '85');
  await win.click('.modal button:has-text("Save")');
  await win.waitForSelector('td:has-text("Veg-tan hide")');
  await win.click('nav a:has-text("Products")');
  await win.click('button:has-text("New product")');
  await win.fill('.modal input[name=name]', 'Leather Belt');
  await win.fill('.modal input[name=defaultUnitPrice]', '450');
  await win.fill('.modal input[name=defaultProductionValue]', '14');
  await win.fill('.modal input[name=defaultProductionUnit]', 'days');
  await win.fill('.modal textarea[name=description]', 'Full-grain, hand stitched');
  await win.click('.modal button:has-text("Save")');
  await win.waitForSelector('td:has-text("Leather Belt")');
  await win.click('tr:has-text("Leather Belt") button:has-text("Materials")');
  await win.click('.modal button:has-text("Add material")');
  await win.selectOption('.modal .recipe-row select', { label: 'Veg-tan hide (unit)' });
  await win.click('.modal button:has-text("Save")');
  await win.waitForSelector('.toast-ok:has-text("Materials saved")');
  await shot(win, '02-products');
});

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

await step('quote list searches and shows the quote as INVOICED', async () => {
  await win.click('nav a:has-text("Quotes")');
  await win.fill('input[type=search]', 'nkosi');
  await win.waitForSelector('tr:has-text("QT-000001"):has-text("Invoiced")');
  await win.fill('input[type=search]', 'zzz-no-match');
  await win.waitForSelector('td:has-text("No quotes found")');
});

await step('invoice list finds the invoice by source quote number', async () => {
  await win.click('nav a:has-text("Invoices")');
  await win.fill('input[type=search]', 'QT-000001');
  await win.waitForSelector('tr:has-text("INV-000001")');
});

await step('customer history lists the quote and invoice', async () => {
  await win.click('nav a:has-text("Customers")');
  await win.click('tr:has-text("Thandi Nkosi") button:has-text("Edit")');
  await win.waitForSelector('.history a:has-text("QT-000001")');
  await win.waitForSelector('.history a:has-text("INV-000001")');
  await win.click('.modal button:has-text("Cancel")');
});

const stubSave = path => app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, path);

await step('downloads real quote and invoice PDFs through the native save path', async () => {
  const quotePdf = join(userData, 'quote.pdf'), invoicePdf = join(userData, 'invoice.pdf');
  await stubSave(invoicePdf);
  await win.click('nav a:has-text("Invoices")');
  await win.click('tr:has-text("INV-000001")');
  await win.waitForSelector('h1:has-text("INV-000001")');
  await win.click('button:has-text("Download PDF")');
  await win.waitForSelector('.toast-ok:has-text("PDF saved")');
  await stubSave(quotePdf);
  await win.click('a:has-text("View source quote")');
  await win.waitForSelector('h1:has-text("QT-000001")');
  await win.click('button:has-text("Download PDF")');
  await win.waitForSelector('.toast-ok:has-text("PDF saved to")');
  for (const f of [quotePdf, invoicePdf]) {
    assert.ok(existsSync(f), `${f} exists`);
    assert.equal(readFileSync(f).subarray(0, 5).toString(), '%PDF-');
    assert.ok(statSync(f).size > 2000, 'PDF has real content');
  }
});

await step('backs up, then restores and discards later changes', async () => {
  const backup = join(userData, 'e2e-backup.sqlite');
  await stubSave(backup);
  await win.click('nav a:has-text("Backup & restore")');
  await win.click('button:has-text("Create backup")');
  await win.waitForSelector('.toast-ok:has-text("Backup saved")');
  assert.ok(existsSync(backup));

  await win.click('nav a:has-text("Customers")');            // change data AFTER the backup
  await win.click('button:has-text("New customer")');
  await win.fill('.modal input[name=name]', 'Added After Backup');
  await win.click('.modal button:has-text("Save")');
  await win.waitForSelector('td:has-text("Added After Backup")');

  await app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
    dialog.showMessageBox = async () => ({ response: 0 });
  }, backup);
  await win.click('nav a:has-text("Backup & restore")');
  await win.click('button:has-text("Restore backup")');
  await win.waitForSelector('h1:has-text("Dashboard")');       // app reloads to the dashboard after restore
  await win.click('nav a:has-text("Customers")');
  await win.waitForSelector('td:has-text("Thandi Nkosi")');
  assert.equal(await win.locator('td:has-text("Added After Backup")').count(), 0, 'post-backup customer is gone');
  await win.click('nav a:has-text("Invoices")');
  await win.waitForSelector('tr:has-text("INV-000001"):has-text("Partially paid")');
});

await step('rejects a corrupt backup file and keeps data', async () => {
  const junk = join(userData, 'junk.sqlite');
  (await import('node:fs')).writeFileSync(junk, 'not a database');
  await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, junk);
  await win.click('nav a:has-text("Backup & restore")');
  await win.click('button:has-text("Restore backup")');
  await win.waitForSelector('.toast-err:has-text("not a valid backup")');
  await win.click('nav a:has-text("Customers")');
  await win.waitForSelector('td:has-text("Thandi Nkosi")');
});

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

await step('the exposed bridge cannot reach internals', async () => {
  const r = await win.evaluate(() => window.lq.call('BackupService', 'restoreBackup', '/etc/passwd'));
  assert.deepEqual(r, { ok: false, message: 'Unknown operation.' });
  assert.equal(await win.evaluate(() => typeof window.require), 'undefined');
  assert.equal(await win.evaluate(() => typeof window.process), 'undefined');
});

assert.deepEqual(problems, [], 'no console errors or CSP violations');
await app.close();

// Simulate an update: the user last saw an older version, so the next start is the first start after an update.
writeFileSync(join(userData, 'data', 'preferences.json'), JSON.stringify({ autoUpdate: true, lastSeenVersion: '0.1.0' }));
console.log('Launch 2 (restart: data must persist)');
({ app, win, problems } = await launch());
await step('after an update the app says so and lists the changes from the changelog shipped with it', async () => {
  await win.waitForSelector('.modal .whatsnew');
  assert.match(await win.textContent('.modal h2'), /^Updated to version \d+\.\d+\.\d+$/);
  assert.match(await win.textContent('.modal .whatsnew'), /updated from version 0\.1\.0/);
  const items = await win.locator('.modal .whatsnew li').allTextContents();
  assert.ok(items.length >= 1, 'at least one change is listed');
  const changelog = readFileSync('CHANGELOG.md', 'utf8');
  for (const item of items) assert.ok(changelog.includes(item), `"${item}" comes from CHANGELOG.md`);
  await shot(win, '07-whats-new');
  await win.click('.modal button:has-text("Got it")');
  await win.waitForSelector('.modal', { state: 'detached' });
});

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
assert.deepEqual(problems, []);
await app.close();

console.log('Launch 3 (the notice must not come back)');
({ app, win, problems } = await launch());
await step('the "what\'s new" window is shown only once', async () => {
  await win.waitForTimeout(800);   // give it time to (wrongly) appear
  assert.equal(await win.locator('.modal').count(), 0);
});
assert.deepEqual(problems, []);
await app.close();
console.log('E2E passed');
