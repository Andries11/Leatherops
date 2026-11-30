// Backup and restore ask inside the app first, and the Windows dialogs stay as the second safeguard (#161, owner request).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, app, step, userData } = t;

  await step('Create backup and Restore backup show an in-app question first; Cancel and Esc change nothing; Continue still reaches the Windows dialogs (#161)', async () => {
    const backup = join(userData, 'e2e-backup.sqlite');                       // made by the earlier backup step
    assert.ok(existsSync(backup), 'the earlier backup step left a backup file');
    // Count every native dialog instead of showing it.
    await app.evaluate(({ dialog }, file) => {
      globalThis.__dlg = { save: 0, open: 0, box: 0 };
      dialog.showSaveDialog = async () => { globalThis.__dlg.save++; return { canceled: true }; };
      dialog.showOpenDialog = async () => { globalThis.__dlg.open++; return { canceled: false, filePaths: [file] }; };
      dialog.showMessageBox = async () => { globalThis.__dlg.box++; return { response: 1 }; };            // 1 = Cancel on the native "Replace all current data?" box
    }, backup);
    const dialogs = () => app.evaluate(() => ({ ...globalThis.__dlg }));
    const noModal = () => win.waitForSelector('.modal', { state: 'detached' });

    await win.click('nav a:has-text("Backup & restore")');

    // --- Create backup: the in-app question comes first.
    await win.click('button:has-text("Create backup")');
    await win.waitForSelector('.modal');
    assert.match(await win.textContent('.modal h2'), /backup/i);
    assert.deepEqual(await dialogs(), { save: 0, open: 0, box: 0 }, 'no Windows dialog before the user answers the in-app question');
    assert.equal(await win.evaluate(() => document.activeElement?.textContent), 'Cancel', 'Cancel is the default button');
    await win.click('.modal button:has-text("Cancel")'); await noModal();
    assert.deepEqual(await dialogs(), { save: 0, open: 0, box: 0 }, 'Cancel opened nothing');

    await win.click('button:has-text("Create backup")'); await win.waitForSelector('.modal');
    await win.keyboard.press('Escape'); await noModal();
    assert.deepEqual(await dialogs(), { save: 0, open: 0, box: 0 }, 'Esc opened nothing');

    await win.click('button:has-text("Create backup")'); await win.waitForSelector('.modal');
    await win.click('.modal button:has-text("Choose where to save")'); await noModal();
    await win.waitForFunction(() => true);
    assert.equal((await dialogs()).save, 1, 'Continue reaches the Windows save dialog');

    // --- Restore backup: the in-app question names the consequence, then the Windows dialog, then the native confirmation.
    await win.click('button:has-text("Restore backup")'); await win.waitForSelector('.modal');
    const text = await win.textContent('.modal');
    assert.match(text, /ALL/); assert.match(text, /safety copy/i); assert.match(text, /replace/i);
    assert.equal((await dialogs()).open, 0, 'no Windows file dialog before the user answers');
    assert.equal(await win.evaluate(() => document.activeElement?.textContent), 'Cancel', 'Cancel is the default button');
    await win.click('.modal button:has-text("Cancel")'); await noModal();
    assert.equal((await dialogs()).open, 0, 'Cancel opened nothing');

    await win.click('button:has-text("Restore backup")'); await win.waitForSelector('.modal');
    await win.click('.modal button:has-text("Yes, replace my data")'); await noModal();
    await win.waitForFunction(() => document.querySelector('h1')?.textContent === 'Backup & restore');
    const after = await dialogs();
    assert.equal(after.open, 1, 'Continue reaches the Windows file dialog');
    assert.equal(after.box, 1, 'the native "Replace all current data?" confirmation is still shown as the second safeguard');
    assert.equal(await win.textContent('h1'), 'Backup & restore', 'answering Cancel on the native box restored nothing (still on this screen)');
  });
}
