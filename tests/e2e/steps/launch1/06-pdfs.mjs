// Real quote and invoice PDFs through the native save path
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, step, userData, stubSave } = t;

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
}
