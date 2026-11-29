import assert from 'node:assert/strict';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scenario } from '../lib/types.ts';
import type { AppSession } from '../lib/Session.ts';
import { createCustomer, makeInvoice, mainText, nav } from '../lib/ui.ts';

type S = Scenario<AppSession>;

export const s09: S = { id: 'S09', title: 'Backup and restore: restore returns the data to the backup; a damaged file is refused', run: async c => {
  const { win } = c.session;
  const backup = join(c.session.userData, 'smoke-backup.sqlite');
  const junk = join(c.session.userData, 'smoke-junk.sqlite');
  await c.step('create some data and a backup', async () => {
    await createCustomer(win, 'Backup Customer');
    await c.session.stubSave(backup);
    await nav(win, 'Backup & restore');
    await win.click('button:has-text("Create backup")');
    await win.click('.modal button:has-text("Choose where to save")');   // #161: the in-app question comes first
    await win.waitForSelector('.toast-ok:has-text("Backup saved")');
    assert.ok(existsSync(backup) && statSync(backup).size > 1000, 'the backup file exists and has content');
  });
  await c.step('change the data after the backup', async () => { await createCustomer(win, 'After Backup'); });
  await c.step('restoring the backup brings back the old data and removes the later change', async () => {
    await c.session.stubOpen([backup]);
    await c.session.stubConfirm(0);
    await nav(win, 'Backup & restore');
    await win.click('button:has-text("Restore backup")');
    await win.click('.modal button:has-text("Yes, replace my data")');   // #161: the in-app question comes first
    await win.waitForSelector('h1:has-text("Dashboard")');
    await nav(win, 'Customers');
    await win.waitForSelector('td:has-text("Backup Customer")');
    assert.equal(await win.locator('td:has-text("After Backup")').count(), 0, 'the change made after the backup is gone');
  });
  await c.step('a damaged backup file is refused with a friendly message and the data is untouched', async () => {
    writeFileSync(junk, 'this is not a database');
    await c.session.stubOpen([junk]);
    await nav(win, 'Backup & restore');
    await win.click('button:has-text("Restore backup")');
    await win.click('.modal button:has-text("Yes, replace my data")');   // #161: the in-app question comes first
    await win.waitForSelector('.toast-err:has-text("not a valid backup")');
    await nav(win, 'Customers');
    await win.waitForSelector('td:has-text("Backup Customer")');
  });
} };

export const s10: S = { id: 'S10', title: 'Everything survives closing and reopening the app (customer, quote, invoice)', run: async c => {
  await c.step('create a customer, quote and invoice', async () => { await makeInvoice(c.session.win, 'Persist Customer', 'Persist Belt'); });
  await c.step('close and reopen the app', async () => { await c.session.restart(); });
  await c.step('the invoice, the quote and the customer are all still there with the same numbers', async () => {
    const { win } = c.session;
    await nav(win, 'Invoices');
    await win.waitForSelector('tr:has-text("INV-"):has-text("Persist Customer"):has-text("R4,050.00")');
    await nav(win, 'Quotes');
    await win.waitForSelector('tr:has-text("QT-"):has-text("Persist Customer"):has-text("Invoiced"):has-text("R4,050.00")');
    await nav(win, 'Customers');
    await win.waitForSelector('td:has-text("Persist Customer")');
  });
  await c.step('searching quotes and invoices finds them', async () => {
    const { win } = c.session;
    await nav(win, 'Quotes'); await win.fill('input[type=search]', 'persist'); await win.waitForSelector('tr:has-text("QT-")');
    await nav(win, 'Invoices'); await win.fill('input[type=search]', 'QT-'); await win.waitForSelector('tr:has-text("INV-")');
  });
} };

export const s11: S = { id: 'S11', title: 'Updates: version shown, switch on by default, a friendly status, never a technical error', run: async c => {
  const { win } = c.session;
  await c.step('the Updates section shows the version and the switch is on by default', async () => {
    await nav(win, 'Business settings');
    await win.waitForSelector('.updates');
    assert.match((await win.textContent('#update-version'))!, /^Version \d+\.\d+\.\d+$/);
    assert.equal(await win.isChecked('#update-toggle'), true, 'automatic updates default to ON');
  });
  await c.step(c.options.mode === 'dev' ? 'a development run says updates only work in the installed app' : 'the installed app reports a friendly update status', async () => {
    if (c.options.mode === 'dev') {
      await win.waitForSelector('#update-message:has-text("only work in the installed app")');
      assert.equal(await win.isDisabled('#update-check'), true);
      return;
    }
    await win.click('#update-check');
    const friendly = /latest version|offline|ready|Downloading|Checking|switched off|Waiting/i;
    await win.waitForFunction(() => !/Loading|Checking for updates/.test(document.querySelector('#update-message').textContent), null, { timeout: 45_000 }).catch(() => undefined);
    const message = (await win.textContent('#update-message'))!;
    c.note(`update status: ${message}`);
    assert.match(message, friendly);
  });
  await c.step('the status never shows technical error text', async () => {
    const message = (await win.textContent('#update-message'))!;
    assert.doesNotMatch(message, /ENOTFOUND|getaddrinfo|ECONN|Error:|stack|undefined/i);
    assert.ok((await mainText(win)).length > 0);
    await c.session.shot('updates-panel');
  });
} };
