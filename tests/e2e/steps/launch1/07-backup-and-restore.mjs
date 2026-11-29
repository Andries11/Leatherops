// Backup, restore and a corrupt backup
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, app, step, userData, stubSave } = t;

  await step('backs up, then restores and discards later changes', async () => {
    const backup = join(userData, 'e2e-backup.sqlite');
    await stubSave(backup);
    await win.click('nav a:has-text("Backup & restore")');
    await win.click('button:has-text("Create backup")');
    await win.click('.modal button:has-text("Choose where to save")');                // #161: the in-app question comes first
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
    await win.click('.modal button:has-text("Yes, replace my data")');   // #161: the in-app question comes first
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
    await win.click('.modal button:has-text("Yes, replace my data")');   // #161: the in-app question comes first
    await win.waitForSelector('.toast-err:has-text("not a valid backup")');
    await win.click('nav a:has-text("Customers")');
    await win.waitForSelector('td:has-text("Thandi Nkosi")');
  });
}
